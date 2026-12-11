package com.haemalink.backend.repository;

import com.haemalink.backend.dto.analytics.GroupCountDto;
import com.haemalink.backend.model.BloodRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface BloodRequestRepository extends JpaRepository<BloodRequest, Long> {
    Optional<BloodRequest> findByTicketId(String ticketId);
    List<BloodRequest> findByBloodGroup(String bloodGroup);
    List<BloodRequest> findByBloodGroupOrderByCreatedAtDesc(String bloodGroup);
    List<BloodRequest> findByCityIgnoreCase(String city);
    List<BloodRequest> findAllByOrderByCreatedAtDesc();
    List<BloodRequest> findByStatusOrderByCreatedAtDesc(String status);
    List<BloodRequest> findByHospitalIdOrderByCreatedAtDesc(Long hospitalId);
    List<BloodRequest> findByHospitalNameIgnoreCaseOrderByCreatedAtDesc(String hospitalName);

    @Query("SELECT r FROM BloodRequest r WHERE r.hospitalId = :hospitalId OR (r.hospitalId IS NULL AND LOWER(r.hospitalName) = LOWER(:hospitalName)) ORDER BY r.createdAt DESC")
    List<BloodRequest> findByHospitalIdOrHospitalNameIgnoreCase(@Param("hospitalId") Long hospitalId, @Param("hospitalName") String hospitalName);

    /**
     * Requests whose status contains the given value (case-insensitive).
     * Used to count fulfilled requests, e.g. "Fulfilled".
     */
    @Query("SELECT COUNT(r) FROM BloodRequest r WHERE LOWER(r.status) LIKE LOWER(CONCAT('%', :status, '%'))")
    long countByStatusContaining(@Param("status") String status);

    /**
     * Requests whose status does not contain the given value (case-insensitive).
     * Used to count pending requests as everything that is not fulfilled.
     */
    @Query("SELECT COUNT(r) FROM BloodRequest r WHERE LOWER(r.status) NOT LIKE LOWER(CONCAT('%', :status, '%'))")
    long countByStatusNotContaining(@Param("status") String status);

    /**
     * Requests whose priority contains the given value (case-insensitive).
     * Used by the dashboard STAT critical counter.
     */
    @Query("SELECT COUNT(r) FROM BloodRequest r WHERE LOWER(r.priority) LIKE LOWER(CONCAT('%', :priority, '%'))")
    long countByPriorityContaining(@Param("priority") String priority);

    // Analytics Aggregated Queries
    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(r.bloodGroup, COUNT(r)) FROM BloodRequest r GROUP BY r.bloodGroup ORDER BY COUNT(r) DESC")
    List<GroupCountDto> countRequestsByBloodGroup();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(r.status, COUNT(r)) FROM BloodRequest r GROUP BY r.status ORDER BY COUNT(r) DESC")
    List<GroupCountDto> countRequestsByStatus();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(r.bloodGroup, COUNT(r)) FROM BloodRequest r WHERE r.createdAt >= :start AND r.createdAt <= :end GROUP BY r.bloodGroup ORDER BY COUNT(r) DESC")
    List<GroupCountDto> countRequestsByBloodGroupBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(r.status, COUNT(r)) FROM BloodRequest r WHERE r.createdAt >= :start AND r.createdAt <= :end GROUP BY r.status ORDER BY COUNT(r) DESC")
    List<GroupCountDto> countRequestsByStatusBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT COALESCE(SUM(r.unitsRequired), 0) FROM BloodRequest r")
    long sumUnitsRequired();

    @Query("SELECT COALESCE(SUM(r.unitsRequired), 0) FROM BloodRequest r WHERE r.createdAt >= :start AND r.createdAt <= :end")
    long sumUnitsRequiredBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    long countByCreatedAtBetween(LocalDateTime start, LocalDateTime end);

    @Query("SELECT COUNT(r) FROM BloodRequest r WHERE LOWER(r.status) LIKE LOWER(CONCAT('%', :status, '%')) AND r.createdAt >= :start AND r.createdAt <= :end")
    long countByStatusContainingAndCreatedAtBetween(@Param("status") String status, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT COUNT(r) FROM BloodRequest r WHERE LOWER(r.status) NOT LIKE LOWER(CONCAT('%', :status, '%')) AND r.createdAt >= :start AND r.createdAt <= :end")
    long countByStatusNotContainingAndCreatedAtBetween(@Param("status") String status, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT COUNT(r) FROM BloodRequest r WHERE LOWER(r.priority) LIKE LOWER(CONCAT('%', :priority, '%')) AND r.createdAt >= :start AND r.createdAt <= :end")
    long countByPriorityContainingAndCreatedAtBetween(@Param("priority") String priority, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);
}
