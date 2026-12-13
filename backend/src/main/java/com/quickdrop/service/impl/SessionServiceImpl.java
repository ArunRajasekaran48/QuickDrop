package com.quickdrop.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.quickdrop.dto.SessionCreateResponse;
import com.quickdrop.dto.SessionInfoResponse;
import com.quickdrop.dto.SessionJoinResponse;
import com.quickdrop.dto.JoinSessionRequest;
import com.quickdrop.dto.SignalMessageDTO;
import com.quickdrop.dto.TransferCompletionRequest;
import com.quickdrop.entity.SessionEntity;
import com.quickdrop.entity.Transfer;
import com.quickdrop.entity.User;
import com.quickdrop.enums.SessionStatus;
import com.quickdrop.exception.InvalidSessionStateException;
import com.quickdrop.exception.SessionExpiredException;
import com.quickdrop.exception.SessionFullException;
import com.quickdrop.exception.SessionNotFoundException;
import com.quickdrop.exception.UnauthorizedException;
import com.quickdrop.model.Peer;
import com.quickdrop.model.Session;
import com.quickdrop.repository.SessionRepository;
import com.quickdrop.repository.TransferRepository;
import com.quickdrop.repository.UserRepository;
import com.quickdrop.service.interfaces.SessionService;
import com.quickdrop.util.CodeGenerator;
import com.quickdrop.util.JwtUtil;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
@Service
@Slf4j
@RequiredArgsConstructor
public class SessionServiceImpl implements SessionService {

    private final SessionRepository sessionRepository;
    private final TransferRepository transferRepository;
    private final UserRepository userRepository;
    private final CodeGenerator codeGenerator;
    private final JwtUtil jwtUtil;

    // Keep in-memory for active peer connections
    private final ConcurrentHashMap<String, Session> activeSessions = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, String> roomCodeToSessionId = new ConcurrentHashMap<>();

    private static final int SESSION_EXPIRY_MINUTES = 5;
    private static final int MAX_PEERS = 2;
    private static final String WS_URL = "ws://localhost:8080/signal";

    @Override
    @Transactional
    public SessionCreateResponse createSession(
            SignalMessageDTO.SessionCreateRequest request,
            String creatorEmail
    ) {
        log.info("Creating new session for device: {}", request.getDeviceType());

        User creator = userRepository.findByEmail(creatorEmail)
                .orElseThrow(() -> new UnauthorizedException("Authenticated user not found"));
        String sessionId = UUID.randomUUID().toString();
        String roomCode = codeGenerator.generateRoomCode();

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime expiresAt = now.plusMinutes(SESSION_EXPIRY_MINUTES);

        // Save to database
        SessionEntity entity = SessionEntity.builder()
                .id(UUID.fromString(sessionId))
                .roomCode(roomCode)
                .creator(creator)
                .status(SessionStatus.WAITING)
                .maxPeers(MAX_PEERS)
                .expiresAt(expiresAt)
                .build();

        sessionRepository.save(entity);

        // Create in-memory session for WebRTC
        Session session = Session.builder()
                .sessionId(sessionId)
                .roomCode(roomCode)
                .status(SessionStatus.WAITING)
                .createdAt(now)
                .expiresAt(expiresAt)
                .maxPeers(MAX_PEERS)
                .build();

        activeSessions.put(sessionId, session);
        roomCodeToSessionId.put(roomCode, sessionId);

        log.info("Session created - ID: {}, Code: {}", sessionId, roomCode);

        String qrCodePayload = String.format(
                "{\"sessionId\":\"%s\",\"roomCode\":\"%s\",\"wsUrl\":\"%s\",\"expiresAt\":\"%s\"}",
                sessionId, roomCode, WS_URL, formatDateTime(expiresAt)
        );

        return SessionCreateResponse.builder()
                .sessionId(sessionId)
                .roomCode(roomCode)
                .qrCode(qrCodePayload)
                .wsUrl(WS_URL)
                .expiresAt(formatDateTime(expiresAt))
                .createdAt(formatDateTime(now))
                .build();
    }

    @Override
    public SessionInfoResponse getSessionInfo(String roomCode) {
        log.info("Fetching session info for roomCode: {}", roomCode);

        String sessionId = roomCodeToSessionId.get(roomCode);

        if (sessionId == null) {
            SessionEntity entity = sessionRepository.findByRoomCode(roomCode)
                    .orElseThrow(() -> new SessionNotFoundException(
                            "Session with code " + roomCode + " does not exist or has expired"
                    ));
            sessionId = entity.getId().toString();
        }

        Session session = activeSessions.get(sessionId);

        if (session == null) {
            SessionEntity entity = sessionRepository.findById(UUID.fromString(sessionId))
                    .orElseThrow(() -> new SessionNotFoundException(
                            "Session with code " + roomCode + " does not exist"
                    ));

            if (entity.getExpiresAt().isBefore(LocalDateTime.now())) {
                throw new SessionExpiredException(
                        "Session expired at " + formatDateTime(entity.getExpiresAt())
                );
            }

            session = convertToSession(entity);
            activeSessions.put(sessionId, session);
            roomCodeToSessionId.put(roomCode, sessionId);
        }

        if (session.isExpired()) {
            cleanupSession(session);
            throw new SessionExpiredException(
                    "Session expired at " + formatDateTime(session.getExpiresAt())
            );
        }

        return SessionInfoResponse.builder()
                .sessionId(session.getSessionId())
                .status(session.getStatus().name())
                .peersConnected(session.getPeersConnected())
                .maxPeers(session.getMaxPeers())
                .canJoin(session.canJoin())
                .expiresAt(formatDateTime(session.getExpiresAt()))
                .build();
    }

    @Override
    @Transactional
    public SessionJoinResponse joinSession(
            String roomCode,
            JoinSessionRequest request,
            String userEmail
    ) {
        log.info("Processing join request for roomCode: {}", roomCode);

        User joiningUser = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new UnauthorizedException("Authenticated user not found"));
        String sessionId = roomCodeToSessionId.get(roomCode);

        if (sessionId == null) {
            SessionEntity entity = sessionRepository.findByRoomCode(roomCode)
                    .orElseThrow(() -> new SessionNotFoundException(
                            "Session with code " + roomCode + " does not exist"
                    ));
            sessionId = entity.getId().toString();
        }

        Session session = activeSessions.get(sessionId);
        log.info("Found session in memory: {}", (session != null));

        if (session == null) {
            SessionEntity entity = sessionRepository.findById(UUID.fromString(sessionId))
                    .orElseThrow(() -> new SessionNotFoundException(
                            "Session with code " + roomCode + " does not exist"
                    ));

            session = convertToSession(entity);
            activeSessions.put(sessionId, session);
            roomCodeToSessionId.put(roomCode, sessionId);
        }

        if (session.isExpired()) {
            cleanupSession(session);
            throw new SessionExpiredException(
                    "Session expired at " + formatDateTime(session.getExpiresAt())
            );
        }

        // FIXED: Count only CONNECTED peers (those with active WebSocket)
        long connectedPeers = session.getPeers().values().stream()
                .filter(Peer::isConnected)
                .count();

        log.info("Session {} has {} connected peers (total registered: {})",
                sessionId, connectedPeers, session.getPeers().size());

        // FIXED: Check connected peers, not total registered peers
        if (connectedPeers >= session.getMaxPeers()) {
            throw new SessionFullException(
                    "Session is full. Maximum " + session.getMaxPeers() + " peers allowed."
            );
        }

        if (session.getStatus() != SessionStatus.WAITING && session.getStatus() != SessionStatus.CONNECTED) {
            throw new InvalidSessionStateException(
                    "Session not accepting connections. Status: " + session.getStatus()
            );
        }

        String peerId = "peer-" + UUID.randomUUID().toString().substring(0, 8);

        Peer peer = Peer.builder()
                .peerId(peerId)
                .sessionId(sessionId)
                .deviceType(request.getDeviceType())
                .userAgent(request.getUserAgent())
                .joinedAt(LocalDateTime.now())
                .build();

        String role = session.getPeers().isEmpty() ? "SENDER" : "RECEIVER";
        String token = jwtUtil.generateToken(peerId, sessionId, role);

        session.getPeers().put(peerId, peer);

        SessionEntity entity = sessionRepository.findById(UUID.fromString(sessionId))
                .orElseThrow(() -> new SessionNotFoundException("Session not found"));
        if ("SENDER".equals(role) && entity.getCreator() == null) {
            entity.setCreator(joiningUser);
        } else if ("RECEIVER".equals(role)) {
            entity.setReceiver(joiningUser);
        }

        // Update status based on connected peers
        if (connectedPeers + 1 >= session.getMaxPeers()) {
            session.setStatus(SessionStatus.CONNECTED);
            entity.setStatus(SessionStatus.CONNECTED);
        }
        sessionRepository.save(entity);

        log.info("Peer {} joined session {} (connected: {}/{})",
                peerId, sessionId, connectedPeers + 1, session.getMaxPeers());

        return SessionJoinResponse.builder()
                .sessionId(sessionId)
                .peerId(peerId)
                .wsUrl(WS_URL)
                .token(token)
                .expiresAt(formatDateTime(session.getExpiresAt()))
                .build();
    }

    @Override
    @Transactional
    public void recordTransfer(
            String sessionId,
            String receiverEmail,
            TransferCompletionRequest request
    ) {
        UUID id = UUID.fromString(sessionId);
        SessionEntity session = sessionRepository.findById(id)
                .orElseThrow(() -> new SessionNotFoundException("Session not found"));
        User receiver = userRepository.findByEmail(receiverEmail)
                .orElseThrow(() -> new UnauthorizedException("Authenticated user not found"));

        if (session.getReceiver() == null
                || !session.getReceiver().getId().equals(receiver.getId())) {
            throw new UnauthorizedException("Only the session receiver can record a completed transfer");
        }
        if (session.getStatus() == SessionStatus.CLOSED
                || session.getStatus() == SessionStatus.EXPIRED
                || session.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new InvalidSessionStateException("Cannot record a transfer for a closed or expired session");
        }

        transferRepository.save(Transfer.builder()
                .session(session)
                .sender(session.getCreator())
                .receiver(receiver)
                .fileName(request.getFileName())
                .fileSize(request.getFileSize())
                .mimeType(request.getMimeType())
                .transferDurationSeconds(request.getTransferDurationSeconds())
                .averageSpeed(request.getAverageSpeed())
                .build());
    }

    @Override
    @Transactional
    public void closeSession(String sessionId, String userEmail) {
        log.info("Closing session: {}", sessionId);

        SessionEntity entity = sessionRepository.findById(UUID.fromString(sessionId))
                .orElseThrow(() -> new SessionNotFoundException("Session not found"));
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new UnauthorizedException("Authenticated user not found"));
        boolean isParticipant = (entity.getCreator() != null
                && entity.getCreator().getId().equals(user.getId()))
                || (entity.getReceiver() != null
                && entity.getReceiver().getId().equals(user.getId()));
        if (!isParticipant) {
            throw new UnauthorizedException("Only a session participant can close the session");
        }

        if (entity.getStatus() != SessionStatus.EXPIRED) {
            entity.setStatus(SessionStatus.CLOSED);
            if (entity.getClosedAt() == null) {
                entity.setClosedAt(LocalDateTime.now());
            }
            sessionRepository.save(entity);
        }

        Session session = activeSessions.get(sessionId);
        if (session != null) {
            session.setStatus(entity.getStatus());
            cleanupSession(session);
        } else {
            roomCodeToSessionId.remove(entity.getRoomCode(), sessionId);
        }

        log.info("Session {} closed", sessionId);
    }

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void expireSessions() {
        LocalDateTime now = LocalDateTime.now();
        for (SessionEntity entity : sessionRepository.findByStatusNotInAndExpiresAtBefore(
                List.of(SessionStatus.CLOSED, SessionStatus.EXPIRED),
                now
        )) {
            entity.setStatus(SessionStatus.EXPIRED);
            if (entity.getClosedAt() == null) {
                entity.setClosedAt(now);
            }
            Session session = activeSessions.get(entity.getId().toString());
            if (session != null) {
                session.setStatus(SessionStatus.EXPIRED);
                cleanupSession(session);
            } else {
                roomCodeToSessionId.remove(entity.getRoomCode(), entity.getId().toString());
            }
        }
    }

    private void cleanupSession(Session session) {
        activeSessions.remove(session.getSessionId());
        roomCodeToSessionId.remove(session.getRoomCode());
    }

    private Session convertToSession(SessionEntity entity) {
        return Session.builder()
                .sessionId(entity.getId().toString())
                .roomCode(entity.getRoomCode())
                .status(entity.getStatus())
                .createdAt(entity.getCreatedAt())
                .expiresAt(entity.getExpiresAt())
                .maxPeers(entity.getMaxPeers())
                .build();
    }

    private String formatDateTime(LocalDateTime dateTime) {
        return dateTime.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }

    public Session getOrLoadSession(String sessionId) {
        // Check in memory first
        Session session = activeSessions.get(sessionId);

        if (session == null) {
            log.info("Session not found in memory – loading from database: {}", sessionId);

            SessionEntity entity = sessionRepository.findById(UUID.fromString(sessionId))
                    .orElseThrow(() -> new SessionNotFoundException("Session " + sessionId + " not found"));

            session = convertToSession(entity);
            activeSessions.put(sessionId, session);
            roomCodeToSessionId.put(entity.getRoomCode(), sessionId);
        }

        return session;
    }
}