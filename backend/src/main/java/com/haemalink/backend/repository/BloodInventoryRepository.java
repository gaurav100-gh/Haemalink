package com.haemalink.backend.repository;

import com.haemalink.backend.dto.analytics.GroupCountDto;
import com.haemalink.backend.model.BloodComponentType;
import com.haemalink.backend.model.BloodInventory;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.model.InventoryStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface BloodInventoryRepository extends JpaRepository<BloodInventory, Long> {

    Optional<BloodInventory> findByInventoryReferenceId(String inventoryReferenceId);

    boolean existsByInventoryReferenceId(String inventoryReferenceId);

    List<BloodInventory> findByHospital_HospitalReferenceIdOrderByExpiryDateAsc(String hospitalReferenceId);

    List<BloodInventory> findByHospital_IdOrderByExpiryDateAsc(Long hospitalId);

    @Query("SELECT b FROM BloodInventory b WHERE b.expiryDate < :today AND b.status IN (com.haemalink.backend.model.InventoryStatus.AVAILABLE, com.haemalink.backend.model.InventoryStatus.RESERVED)")
    List<BloodInventory> findPastExpiryBatchesNeedingSync(@Param("today") LocalDate today);

    @Query("SELECT coalesce(sum(b.availableUnits), 0) FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED")
    long countTotalAvailableUnits(@Param("today") LocalDate today);

    @Query("SELECT count(b) FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.expiryDate <= :targetDate " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED")
    long countExpiringSoonBatches(@Param("today") LocalDate today, @Param("targetDate") LocalDate targetDate);

    @Query("SELECT count(b) FROM BloodInventory b " +
           "WHERE (b.status = com.haemalink.backend.model.InventoryStatus.EXPIRED OR b.expiryDate < :today) " +
           "AND b.status != com.haemalink.backend.model.InventoryStatus.DISCARDED " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED")
    long countExpiredBatches(@Param("today") LocalDate today);

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(b.bloodGroup, coalesce(sum(b.availableUnits), 0)) " +
           "FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "GROUP BY b.bloodGroup " +
           "ORDER BY sum(b.availableUnits) DESC")
    List<GroupCountDto> countAvailableUnitsByBloodGroup(@Param("today") LocalDate today);

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(cast(b.componentType as string), coalesce(sum(b.availableUnits), 0)) " +
           "FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "GROUP BY b.componentType " +
           "ORDER BY sum(b.availableUnits) DESC")
    List<GroupCountDto> countAvailableUnitsByComponentType(@Param("today") LocalDate today);

    @Query("SELECT new com.haemalink.backend.dto.analytics.GroupCountDto(b.hospital.hospitalName, coalesce(sum(b.availableUnits), 0)) " +
           "FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "GROUP BY b.hospital.hospitalName " +
           "ORDER BY sum(b.availableUnits) DESC")
    List<GroupCountDto> countAvailableUnitsByHospital(@Param("today") LocalDate today);

    @Query("SELECT b FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.expiryDate <= :targetDate " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "ORDER BY b.expiryDate ASC")
    List<BloodInventory> findExpiringSoonBatches(@Param("today") LocalDate today, @Param("targetDate") LocalDate targetDate);

    @Query("SELECT b FROM BloodInventory b " +
           "WHERE (b.status = com.haemalink.backend.model.InventoryStatus.EXPIRED OR b.expiryDate < :today) " +
           "AND b.status != com.haemalink.backend.model.InventoryStatus.DISCARDED " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "ORDER BY b.expiryDate DESC")
    List<BloodInventory> findExpiredBatches(@Param("today") LocalDate today);

    @Query("SELECT b FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.availableUnits <= :threshold " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "ORDER BY b.availableUnits ASC")
    List<BloodInventory> findLowStockBatches(@Param("today") LocalDate today, @Param("threshold") int threshold);

    @Query("SELECT b FROM BloodInventory b " +
           "WHERE b.status = com.haemalink.backend.model.InventoryStatus.AVAILABLE " +
           "AND b.expiryDate >= :today " +
           "AND b.hospital.hospitalReferenceId = :hospitalRef " +
           "AND b.hospital.status = com.haemalink.backend.model.HospitalStatus.APPROVED " +
           "ORDER BY b.bloodGroup ASC, b.componentType ASC")
    List<BloodInventory> findAvailableByHospitalRef(@Param("hospitalRef") String hospitalRef, @Param("today") LocalDate today);
}
