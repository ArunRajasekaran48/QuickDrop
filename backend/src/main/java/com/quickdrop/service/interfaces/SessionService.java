package com.quickdrop.service.interfaces;

import com.quickdrop.dto.JoinSessionRequest;
import com.quickdrop.dto.SessionCreateResponse;
import com.quickdrop.dto.SessionInfoResponse;
import com.quickdrop.dto.SessionJoinResponse;
import com.quickdrop.dto.SignalMessageDTO;
import com.quickdrop.dto.TransferCompletionRequest;

public interface SessionService {
    SessionCreateResponse createSession(SignalMessageDTO.SessionCreateRequest createRequest, String creatorEmail);

    SessionInfoResponse getSessionInfo(String roomCode);

    SessionJoinResponse joinSession(String roomCode, JoinSessionRequest request, String userEmail);

    void recordTransfer(String sessionId, String receiverEmail, TransferCompletionRequest request);

    void closeSession(String sessionId, String userEmail);
}
