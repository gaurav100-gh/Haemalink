package com.haemalink.backend.repository;

import com.haemalink.backend.dto.analytics.GroupCountDto;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface DonorRepository extends JpaRepository<Donor, Long> {
    Optional<Donor> findByDonorReferenceId(String donorReferenceId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Donor d WHERE d.donorReferenceId = :donorReferenceId")
    Optional<Donor> findByDonorReferenceIdForUpdate(@Param("donorReferenceId") String donorReferenceId);
    Optional<Donor> findByUserId(Long userId);
    boolean existsByUserId(Long userId);
    Optional<Donor> findByEmail(String email);
    Optional<Donor> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    Optional<Donor> findByPhone(String phone);
    boolean existsByPhone(String phone);

    @Query("SELECT d FROM Donor d WHERE d.userId IS NOT NULL AND " +
           "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(d.phone, ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), '+', '') IN :normalizedDigits")
    List<Donor> findLinkedDonorsByNormalizedPhoneDigitsIn(@Param("normalizedDigits") Collection<String> normalizedDigits);
    long countByEmailIgnoreCase(String email);
    List<Donor> findByBloodGroup(String bloodGroup);
    List<Donor> findByCityIgnoreCase(String city);
    List<Donor> findAllByOrderByRegisteredAtDesc();

    /** Donors a doctor has explicitly approved and who are currently available. */
    List<Donor> findByMedicalStatusAndAvailabilityStatusOrderByRegisteredAtDesc(
            DonorMedicalStatus medicalStatus,
            String availabilityStatus
    );

    /** Review queue: donors who have never been reviewed or were deferred. */
    List<Donor> findByMedicalStatusInOrderByRegisteredAtDesc(Collection<DonorMedicalStatus> medicalStatuses);

    List<Donor> findByMedicalStatusOrderByRegisteredAtDesc(DonorMedicalStatus medicalStatus);

    long countByMedicalStatus(DonorMedicalStatus medicalStatus);

    long countByMedicalStatusAndAvailabilityStatus(DonorMedicalStatus medicalStatus, String availabilityStatus);

    // Analytics Aggregated Queries
    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.bloodGroup, COUNT(d)) FROM Donor d GROUP BY d.bloodGroup ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDonorsByBloodGroup();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.city, COUNT(d)) FROM Donor d GROUP BY d.city ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDonorsByCity();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.availabilityStatus, COUNT(d)) FROM Donor d GROUP BY d.availabilityStatus ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDonorsByAvailability();

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.bloodGroup, COUNT(d)) FROM Donor d WHERE d.registeredAt >= :start AND d.registeredAt <= :end GROUP BY d.bloodGroup ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDonorsByBloodGroupBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.city, COUNT(d)) FROM Donor d WHERE d.registeredAt >= :start AND d.registeredAt <= :end GROUP BY d.city ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDonorsByCityBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(d.availabilityStatus, COUNT(d)) FROM Donor d WHERE d.registeredAt >= :start AND d.registeredAt <= :end GROUP BY d.availabilityStatus ORDER BY COUNT(d) DESC")
    List<GroupCountDto> countDonorsByAvailabilityBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    long countByRegisteredAtBetween(LocalDateTime start, LocalDateTime end);

    long countByMedicalStatusAndRegisteredAtBetween(DonorMedicalStatus medicalStatus, LocalDateTime start, LocalDateTime end);
}
