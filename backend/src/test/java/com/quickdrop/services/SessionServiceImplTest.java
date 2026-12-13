package com.quickdrop.services;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.socket.WebSocketSession;

import com.quickdrop.dto.JoinSessionRequest;
import com.quickdrop.dto.SessionCreateResponse;
import com.quickdrop.dto.SessionJoinResponse;
import com.quickdrop.dto.SignalMessageDTO;
import com.quickdrop.dto.TransferCompletionRequest;
import com.quickdrop.entity.SessionEntity;
import com.quickdrop.entity.User;
import com.quickdrop.enums.SessionStatus;
import com.quickdrop.exception.SessionExpiredException;
import com.quickdrop.exception.SessionFullException;
import com.quickdrop.model.Peer;
import com.quickdrop.model.Session;
import com.quickdrop.repository.SessionRepository;
import com.quickdrop.repository.TransferRepository;
import com.quickdrop.repository.UserRepository;
import com.quickdrop.service.impl.SessionServiceImpl;
import com.quickdrop.util.CodeGenerator;
import com.quickdrop.util.JwtUtil;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@ExtendWith(MockitoExtension.class)
class SessionServiceImplTest {

    @Mock
    private SessionRepository sessionRepository;

    @Mock
    private TransferRepository transferRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private CodeGenerator codeGenerator;

    @Mock
    private JwtUtil jwtUtil;

    @InjectMocks
    private SessionServiceImpl service;
    // =======================
    // CREATE SESSION TEST
    // =======================

    @Test
    void createSession_shouldStoreSessionAndReturnResponse() {

        when(codeGenerator.generateRoomCode()).thenReturn("TEST123");
        User creator = User.builder().id(UUID.randomUUID()).email("sender@example.com").build();
        when(userRepository.findByEmail("sender@example.com")).thenReturn(Optional.of(creator));

        // SESSION ENTITY CAPTURE
        when(sessionRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        SignalMessageDTO.SessionCreateRequest req = new SignalMessageDTO.SessionCreateRequest("DESKTOP", "Chrome");

        SessionCreateResponse response = service.createSession(req, "sender@example.com");

        // ✅ Validate output
        assertNotNull(response.getSessionId());
        assertEquals("TEST123", response.getRoomCode());
        assertNotNull(response.getQrCode());
        assertNotNull(response.getExpiresAt());

        // ✅ Ensure DB save was called
        verify(sessionRepository, times(1)).save(any(SessionEntity.class));
        verify(sessionRepository).save(argThat(entity -> entity.getCreator().equals(creator)));

        // ✅ Validate cache population
        Session s = service.getOrLoadSession(response.getSessionId());
        assertEquals("TEST123", s.getRoomCode());
    }

    // =======================
    // LOAD SESSION FROM DB
    // =======================

    @Test
    void getOrLoadSession_shouldLoadFromDatabaseIfNotInMemory() {

        UUID id = UUID.randomUUID();

        SessionEntity entity = SessionEntity.builder()
                .id(id)
                .roomCode("ROOM1")
                .status(SessionStatus.WAITING)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .maxPeers(2)
                .build();

        when(sessionRepository.findById(id)).thenReturn(Optional.of(entity));

        Session s = service.getOrLoadSession(id.toString());

        assertEquals("ROOM1", s.getRoomCode());
        assertEquals(SessionStatus.WAITING, s.getStatus());

        // ✅ Session now cached
        Session cached = service.getOrLoadSession(id.toString());
        assertSame(s, cached);
    }

    // =======================
    // JOIN SESSION SUCCESS
    // =======================

    @Test
    void joinSession_shouldGenerateTokenAndRegisterPeer() {

        UUID id = UUID.randomUUID();
        String room = "ROOMA";

        User sender = User.builder().id(UUID.randomUUID()).email("sender@example.com").build();
        User receiver = User.builder().id(UUID.randomUUID()).email("receiver@example.com").build();
        SessionEntity entity = SessionEntity.builder()
                .id(id)
                .roomCode(room)
                .creator(sender)
                .status(SessionStatus.WAITING)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .maxPeers(2)
                .build();

        when(userRepository.findByEmail("sender@example.com")).thenReturn(Optional.of(sender));
        when(userRepository.findByEmail("receiver@example.com")).thenReturn(Optional.of(receiver));
        when(sessionRepository.findByRoomCode(room)).thenReturn(Optional.of(entity));
        when(sessionRepository.findById(id)).thenReturn(Optional.of(entity));
        when(jwtUtil.generateToken(any(), any(), any())).thenReturn("FAKE_TOKEN");

        JoinSessionRequest req = new JoinSessionRequest("MOBILE", "Chrome");

        SessionJoinResponse response = service.joinSession(room, req, "sender@example.com");
        SessionJoinResponse receiverResponse = service.joinSession(room, req, "receiver@example.com");

        assertEquals("FAKE_TOKEN", response.getToken());
        assertEquals(id.toString(), response.getSessionId());
        assertEquals("FAKE_TOKEN", receiverResponse.getToken());
        assertEquals(receiver, entity.getReceiver());
    }

    // =======================
    // SESSION FULL
    // =======================

    @Test
    void joinSession_shouldThrowIfSessionFull() {

        UUID id = UUID.randomUUID();
        String room = "FULLROOM";

        // Entity for DB fallback
        SessionEntity entity = SessionEntity.builder()
                .id(id)
                .roomCode(room)
                .status(SessionStatus.WAITING)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .maxPeers(1)
                .build();

        when(sessionRepository.findById(id)).thenReturn(Optional.of(entity));
        User user = User.builder().id(UUID.randomUUID()).email("user@example.com").build();
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));

        // LOAD VIA SERVICE
        Session session = service.getOrLoadSession(id.toString());

        // SAFETY OVERRIDES
        session.setMaxPeers(1);
        session.setStatus(SessionStatus.WAITING);

        // ADD REAL CONNECTED PEER
        Peer connectedPeer = Peer.builder()
                .peerId("peer1")
                .sessionId(id.toString())
                .build();

        // THIS is what makes Peer::isConnected return true
        WebSocketSession wsSession = mock(WebSocketSession.class);
        when(wsSession.isOpen()).thenReturn(true);
        connectedPeer.setWsSession(wsSession);


        session.getPeers().clear();
        session.getPeers().put("peer1", connectedPeer);

        // PROVE TEST STATE BEFORE CALL
        long connected = session.getPeers().values().stream()
                .filter(Peer::isConnected)
                .count();

        System.err.println("TEST DEBUG > connectedPeers = " + connected);
        System.err.println("TEST DEBUG > maxPeers = " + session.getMaxPeers());

        // HARD FAIL IF WRONG
        assertEquals(1, connected);
        assertEquals(1, session.getMaxPeers());

        // ACT
        assertThrows(SessionFullException.class, () ->
                service.joinSession(room, new JoinSessionRequest("DESKTOP", "Chrome"), "user@example.com")
        );
    }



    // =======================
    // EXPIRED SESSION
    // =======================

    @Test
    void getSessionInfo_shouldThrowIfExpired() {

        UUID id = UUID.randomUUID();
        String room = "OLD";

        SessionEntity entity = SessionEntity.builder()
                .id(id)
                .roomCode(room)
                .status(SessionStatus.WAITING)
                .expiresAt(LocalDateTime.now().minusMinutes(1))
                .maxPeers(2)
                .build();

        when(sessionRepository.findByRoomCode(room)).thenReturn(Optional.of(entity));
        when(sessionRepository.findById(id)).thenReturn(Optional.of(entity));

        assertThrows(SessionExpiredException.class, () -> service.getSessionInfo(room));
    }

    // =======================
    // CLOSE SESSION
    // =======================

    @Test
    void closeSession_shouldRequireParticipantAndUpdateStatus() {

        UUID id = UUID.randomUUID();
        String sid = id.toString();

        User creator = User.builder().id(UUID.randomUUID()).email("sender@example.com").build();
        SessionEntity entity = SessionEntity.builder()
                .id(id)
                .roomCode("CL")
                .creator(creator)
                .status(SessionStatus.WAITING)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .maxPeers(2)
                .build();


        when(sessionRepository.findById(id)).thenReturn(Optional.of(entity));
        when(userRepository.findByEmail("sender@example.com")).thenReturn(Optional.of(creator));

        service.closeSession(sid, "sender@example.com");

        verify(sessionRepository, times(1)).save(any());
        assertEquals(SessionStatus.CLOSED, entity.getStatus());
        assertNotNull(entity.getClosedAt());
    }

    @Test
    void recordTransfer_shouldSaveCompletedTransferForSessionReceiver() {
        UUID id = UUID.randomUUID();
        User sender = User.builder().id(UUID.randomUUID()).email("sender@example.com").build();
        User receiver = User.builder().id(UUID.randomUUID()).email("receiver@example.com").build();
        SessionEntity session = SessionEntity.builder()
                .id(id)
                .roomCode("ROOM")
                .creator(sender)
                .receiver(receiver)
                .status(SessionStatus.CONNECTED)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .build();
        when(sessionRepository.findById(id)).thenReturn(Optional.of(session));
        when(userRepository.findByEmail("receiver@example.com")).thenReturn(Optional.of(receiver));

        service.recordTransfer(id.toString(), "receiver@example.com",
                new TransferCompletionRequest("document.pdf", 1024L, "application/pdf", 2, 512L));

        verify(transferRepository).save(argThat(transfer ->
                transfer.getSession() == session
                        && transfer.getSender() == sender
                        && transfer.getReceiver() == receiver
                        && transfer.getFileName().equals("document.pdf")
                        && transfer.getFileSize() == 1024L));
    }

    @Test
    void expireSessions_shouldSetExpiredStatusAndClosedAt() {
        SessionEntity expired = SessionEntity.builder()
                .id(UUID.randomUUID())
                .roomCode("EXPIRED")
                .status(SessionStatus.WAITING)
                .expiresAt(LocalDateTime.now().minusMinutes(1))
                .maxPeers(2)
                .build();
        when(sessionRepository.findByStatusNotInAndExpiresAtBefore(
                anyList(),
                any(LocalDateTime.class)
        ))
                .thenReturn(java.util.List.of(expired));

        service.expireSessions();

        assertEquals(SessionStatus.EXPIRED, expired.getStatus());
        assertNotNull(expired.getClosedAt());
    }
}
