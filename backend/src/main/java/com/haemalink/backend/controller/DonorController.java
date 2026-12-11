package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.DonorPublicDto;
import com.haemalink.backend.dto.DonorRegistrationDto;
import com.haemalink.backend.dto.DonorRegistrationResponseDto;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.service.DonorService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/donors")
public class DonorController {

    private final DonorService donorService;

    @Autowired
    public DonorController(DonorService donorService) {
        this.donorService = donorService;
    }

    @PostMapping({"", "/register"})
    public ResponseEntity<ApiResponse<DonorRegistrationResponseDto>> registerDonor(
            @Valid @RequestBody DonorRegistrationDto registrationDto) {
        Donor savedDonor = donorService.registerDonor(registrationDto);
        return new ResponseEntity<>(
                ApiResponse.success(
                        "Volunteer donor registered successfully in HaemaLink registry",
                        DonorRegistrationResponseDto.from(savedDonor)),
                HttpStatus.CREATED
        );
    }

    /**
     * Public registry listing. Returns the contact-free projection: donor email,
     * phone, medical notes and reviewer details are never included.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<DonorPublicDto>>> getAllDonors() {
        List<DonorPublicDto> donors = donorService.getAllDonors()
                .stream()
                .map(DonorPublicDto::from)
                .toList();
        return ResponseEntity.ok(ApiResponse.success("Donors fetched successfully", donors));
    }

    /**
     * Eligible donors only: explicitly approved by a currently VERIFIED doctor
     * (and belonging to an APPROVED hospital where hospital-affiliated) AND
     * currently available ("Available Now"). Supports backend-enforced filters.
     */
    @GetMapping("/eligible")
    public ResponseEntity<ApiResponse<List<DonorPublicDto>>> getEligibleDonors(
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String availability) {
        List<DonorPublicDto> donors = donorService.getEligibleDonors(bloodGroup, city, location, availability)
                .stream()
                .map(DonorPublicDto::from)
                .toList();
        return ResponseEntity.ok(ApiResponse.success(
                "Medically approved and available donors fetched successfully", donors));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<DonorPublicDto>> getDonorById(@PathVariable Long id) {
        return donorService.getDonorById(id)
                .map(donor -> ResponseEntity.ok(ApiResponse.success("Donor found", DonorPublicDto.from(donor))))
                .orElseGet(() -> new ResponseEntity<>(
                        ApiResponse.<DonorPublicDto>error("Donor not found with ID " + id),
                        HttpStatus.NOT_FOUND));
    }
}
