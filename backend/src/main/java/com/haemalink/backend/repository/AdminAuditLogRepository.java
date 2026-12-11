package com.haemalink.backend.repository;

import com.haemalink.backend.model.AdminAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {

    List<AdminAuditLog> findAllByOrderByCreatedAtDesc();

    List<AdminAuditLog> findByTargetTypeOrderByCreatedAtDesc(String targetType);

    List<AdminAuditLog> findByActionOrderByCreatedAtDesc(String action);

    List<AdminAuditLog> findByTargetTypeAndTargetIdOrderByCreatedAtDesc(String targetType, String targetId);

    List<AdminAuditLog> findByTargetTypeAndTargetIdIn(String targetType, Collection<String> targetIds);

    List<AdminAuditLog> findByTargetIdOrderByCreatedAtDesc(String targetId);

    List<AdminAuditLog> findByActorUserIdOrderByCreatedAtDesc(Long actorUserId);

    List<AdminAuditLog> findByCorrelationIdOrderByCreatedAtDesc(String correlationId);

    List<AdminAuditLog> findByCorrelationIdOrderByIdDesc(String correlationId);
}
