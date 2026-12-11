package com.haemalink.backend.repository;

import com.haemalink.backend.dto.analytics.GroupCountDto;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface HospitalRepository extends JpaRepository<Hospital, Long> {

    Optional<Hospital> findByRegNumber(String regNumber);

    Optional<Hospital> findByRegNumberIgnoreCase(String regNumber);

    boolean existsByRegNumberIgnoreCase(String regNumber);

    Optional<Hospital> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    Optional<Hospital> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    Optional<Hospital> findByHospitalReferenceId(String hospitalReferenceId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT h FROM Hospital h WHERE h.hospitalReferenceId = :hospitalReferenceId")
    Optional<Hospital> findByHospitalReferenceIdForUpdate(@Param("hospitalReferenceId") String hospitalReferenceId);

    List<Hospital> findAllByOrderByRegisteredAtDesc();

    List<Hospital> findByStatusOrderByRegisteredAtDesc(HospitalStatus status);

    long countByStatus(HospitalStatus status);

    // Analytics Aggregated Queries
    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(h.hospitalType, COUNT(h)) FROM Hospital h GROUP BY h.hospitalType ORDER BY COUNT(h) DESC")
    List<GroupCountDto> countHospitalsByType();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(h.hospitalType, COUNT(h)) FROM Hospital h WHERE h.registeredAt >= :start AND h.registeredAt <= :end GROUP BY h.hospitalType ORDER BY COUNT(h) DESC")
    List<GroupCountDto> countHospitalsByTypeBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    long countByRegisteredAtBetween(LocalDateTime start, LocalDateTime end);

    long countByStatusAndRegisteredAtBetween(HospitalStatus status, LocalDateTime start, LocalDateTime end);
}
