package com.haemalink.backend.repository;

import com.haemalink.backend.model.DonorVerificationOtp;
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
public interface DonorVerificationOtpRepository extends JpaRepository<DonorVerificationOtp, Long> {

    List<DonorVerificationOtp> findByUserIdAndDonorIdOrderByCreatedAtDesc(Long userId, Long donorId);

    Optional<DonorVerificationOtp> findTopByUserIdAndDonorIdAndIsUsedFalseOrderByCreatedAtDesc(Long userId, Long donorId);

    Optional<DonorVerificationOtp> findTopByUserIdAndIsUsedFalseOrderByCreatedAtDesc(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM DonorVerificationOtp o WHERE o.userId = :userId AND o.donorId = :donorId AND o.isUsed = false ORDER BY o.createdAt DESC")
    List<DonorVerificationOtp> findActiveOtpsForUpdate(@Param("userId") Long userId, @Param("donorId") Long donorId);

    long countByUserIdAndCreatedAtAfter(Long userId, LocalDateTime timestamp);

    long countByDonorIdAndCreatedAtAfter(Long donorId, LocalDateTime timestamp);
}
