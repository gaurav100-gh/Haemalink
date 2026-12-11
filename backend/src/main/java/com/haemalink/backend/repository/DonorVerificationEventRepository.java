package com.haemalink.backend.repository;

import com.haemalink.backend.model.DonorVerificationEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DonorVerificationEventRepository extends JpaRepository<DonorVerificationEvent, Long> {

    List<DonorVerificationEvent> findByDonorIdOrderByCreatedAtDesc(Long donorId);

    List<DonorVerificationEvent> findByDoctorIdOrderByCreatedAtDesc(Long doctorId);
}
