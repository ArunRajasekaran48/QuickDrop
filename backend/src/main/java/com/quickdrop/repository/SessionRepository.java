package com.quickdrop.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.quickdrop.entity.SessionEntity;
import com.quickdrop.enums.SessionStatus;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SessionRepository extends JpaRepository<SessionEntity, UUID> {

    Optional<SessionEntity> findByRoomCode(String roomCode);

    List<SessionEntity> findByStatusNotInAndExpiresAtBefore(
            Collection<SessionStatus> statuses,
            LocalDateTime now
    );

    List<SessionEntity> findByCreatorIdOrderByCreatedAtDesc(UUID creatorId);
}