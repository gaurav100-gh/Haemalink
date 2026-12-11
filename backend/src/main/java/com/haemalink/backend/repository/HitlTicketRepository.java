package com.haemalink.backend.repository;

import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface HitlTicketRepository extends JpaRepository<HitlTicket, Long> {

    Optional<HitlTicket> findByTicketReferenceId(String ticketReferenceId);

    Optional<HitlTicket> findByIdempotencyKey(String idempotencyKey);

    List<HitlTicket> findByActorUserIdOrderByCreatedAtDesc(Long actorUserId);

    List<HitlTicket> findByStatusOrderByCreatedAtDesc(HitlTicketStatus status);

    /**
     * Retrieves the authoritative current timestamp directly from the MySQL database engine.
     */
    @Query(value = "SELECT CURRENT_TIMESTAMP(6)", nativeQuery = true)
    LocalDateTime getCurrentDatabaseTime();

    /**
     * Unlocked candidate selection for background expiration using MySQL database clock.
     * Selects primary keys without acquiring row locks.
     */
    @Query(value = "SELECT t.id FROM hitl_tickets t WHERE t.status = 'PENDING' AND t.expires_at <= CURRENT_TIMESTAMP(6) ORDER BY t.expires_at ASC LIMIT :limit", nativeQuery = true)
    List<Long> findExpiredTicketIdsUsingDatabaseTime(@Param("limit") int limit);

    /**
     * Backdates a ticket's expires_at timestamp using native SQL for test fixture simulation.
     * Bypasses JPA updatable = false constraint.
     */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    @Query(value = "UPDATE hitl_tickets SET expires_at = :expiresAt WHERE id = :id", nativeQuery = true)
    void backdateTicketExpirationForTesting(@Param("id") Long id, @Param("expiresAt") LocalDateTime expiresAt);

    /**
     * Unlocked candidate selection for background expiration.
     * Selects primary keys without acquiring row locks.
     */
    @Query("SELECT t.id FROM HitlTicket t WHERE t.status = com.haemalink.backend.model.HitlTicketStatus.PENDING AND t.expiresAt <= :now ORDER BY t.expiresAt ASC")
    List<Long> findExpiredTicketIds(@Param("now") LocalDateTime now, Pageable pageable);

    /**
     * Acquires an exclusive row-level lock (SELECT ... FOR UPDATE) on a single ticket by primary key.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM HitlTicket t WHERE t.id = :id")
    Optional<HitlTicket> findByIdForUpdate(@Param("id") Long id);

    /**
     * Acquires an exclusive row-level lock (SELECT ... FOR UPDATE) on a single ticket by reference ID.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM HitlTicket t WHERE t.ticketReferenceId = :ticketReferenceId")
    Optional<HitlTicket> findByTicketReferenceIdForUpdate(@Param("ticketReferenceId") String ticketReferenceId);
}
