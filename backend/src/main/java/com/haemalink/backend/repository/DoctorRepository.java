package com.haemalink.backend.repository;

import com.haemalink.backend.dto.analytics.GroupCountDto;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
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
public interface DoctorRepository extends JpaRepository<Doctor, Long> {

    Optional<Doctor> findByDoctorReferenceId(String doctorReferenceId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Doctor d WHERE d.doctorReferenceId = :doctorReferenceId")
    Optional<Doctor> findByDoctorReferenceIdForUpdate(@Param("doctorReferenceId") String doctorReferenceId);

    Optional<Doctor> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    Optional<Doctor> findByRegNumberIgnoreCase(String regNumber);

    Optional<Doctor> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByRegNumberIgnoreCase(String regNumber);

    List<Doctor> findAllByOrderByRegisteredAtDesc();

    List<Doctor> findAllByStatusOrderByRegisteredAtDesc(DoctorStatus status);

    List<Doctor> findByHospitalIdOrderByRegisteredAtDesc(Long hospitalId);

    long countByStatus(DoctorStatus status);

    // Analytics Aggregated Queries
    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.specialization, COUNT(d)) FROM Doctor d GROUP BY d.specialization ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDoctorsBySpecialization();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.specialization, COUNT(d)) FROM Doctor d WHERE d.registeredAt >= :start AND d.registeredAt <= :end GROUP BY d.specialization ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDoctorsBySpecializationBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    long countByRegisteredAtBetween(LocalDateTime start, LocalDateTime end);

    long countByStatusAndRegisteredAtBetween(DoctorStatus status, LocalDateTime start, LocalDateTime end);
}
