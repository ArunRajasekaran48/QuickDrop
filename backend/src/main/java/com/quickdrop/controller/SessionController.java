package com.quickdrop.controller;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.quickdrop.constant.Constant;
import com.quickdrop.dto.JoinSessionRequest;
import com.quickdrop.dto.SessionCreateResponse;
import com.quickdrop.dto.SessionInfoResponse;
import com.quickdrop.dto.SessionJoinResponse;
import com.quickdrop.dto.SignalMessageDTO;
import com.quickdrop.dto.TransferCompletionRequest;
import com.quickdrop.service.interfaces.SessionService;

@RestController
@Slf4j
@RequiredArgsConstructor
@RequestMapping(Constant.V_1_SESSIONS)
public class SessionController {


    private final SessionService sessionService;

    /**
     * Create a new file-sharing session (Sender initiates)
     *
     * @param request Device type and user agent info
     * @return Session details with QR code for sharing
     */
    @PostMapping
    public ResponseEntity<SessionCreateResponse> createSession(
            @RequestBody SignalMessageDTO.SessionCreateRequest request,
            Authentication authentication
    ) {
        log.info("Creating session - Device: {}, UA: {}",
                request.getDeviceType(), request.getUserAgent());

        SessionCreateResponse response = sessionService.createSession(request, authentication.getName());

        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    /**
     * Get session information (Receiver checks before joining)
     *
     * @param roomCode The human-readable room code (e.g., SWIFT-7284)
     * @return Session status and joinability info
     */
    @GetMapping("/{roomCode}")
    public ResponseEntity<SessionInfoResponse> getSessionInfo(
            @PathVariable String roomCode
    ) {
        log.info("Getting session info for roomCode={}", roomCode);

        SessionInfoResponse response = sessionService.getSessionInfo(roomCode);

        return ResponseEntity.ok(response);
    }

    /**
     * Join an existing session (Receiver joins)
     *
     * @param roomCode The room code to join
     * @param request Device type and user agent info
     * @return Peer ID, WebSocket URL, and auth token
     */
    @PostMapping("/{roomCode}/join")
    public ResponseEntity<SessionJoinResponse> joinSession(
            @PathVariable String roomCode,
            @RequestBody JoinSessionRequest request,
            Authentication authentication
    ) {
        log.info("Joining session - roomCode={}, Device: {}",
                roomCode, request.getDeviceType());

        SessionJoinResponse response = sessionService.joinSession(roomCode, request, authentication.getName());

        return ResponseEntity.ok(response);
    }

    /**
     * Close/terminate a session (Either sender or receiver can close)
     *
     * @param sessionId The session UUID to close
     * @param authentication Authenticated session participant
     * @return No content on success
     */
    @DeleteMapping("/{sessionId}")
    public ResponseEntity<Void> closeSession(
            @PathVariable String sessionId,
            Authentication authentication
    ) {
        log.info("Close session endpoint called for sessionId={}", sessionId);

        sessionService.closeSession(sessionId, authentication.getName());

        // 204 No Content - successful deletion, no body needed
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{sessionId}/transfers")
    public ResponseEntity<Void> recordTransfer(
            @PathVariable String sessionId,
            @Valid @RequestBody TransferCompletionRequest request,
            Authentication authentication
    ) {
        sessionService.recordTransfer(sessionId, authentication.getName(), request);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

}