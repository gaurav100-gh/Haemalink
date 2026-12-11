package com.haemalink.backend.repository;

import com.haemalink.backend.model.IdempotentRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface IdempotentRequestRepository extends JpaRepository<IdempotentRequest, String> {

    Optional<IdempotentRequest> findByIdempotencyKey(String idempotencyKey);

    Optional<IdempotentRequest> findByCorrelationId(String correlationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM IdempotentRequest r WHERE r.idempotencyKey = :key")
    Optional<IdempotentRequest> findByIdempotencyKeyForUpdate(@Param("key") String key);
}
