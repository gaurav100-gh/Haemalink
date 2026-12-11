package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.HospitalRegistrationDto;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.service.HospitalService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/hospitals")
public class HospitalController {

    private final HospitalService hospitalService;

    @Autowired
    public HospitalController(HospitalService hospitalService) {
        this.hospitalService = hospitalService;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Hospital>> registerHospital(@Valid @RequestBody HospitalRegistrationDto registrationDto) {
        Hospital savedHospital = hospitalService.registerHospital(registrationDto);
        return new ResponseEntity<>(
                ApiResponse.success("Hospital registered successfully in HaemaLink partner network", savedHospital),
                HttpStatus.CREATED
        );
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Hospital>>> getAllHospitals() {
        List<Hospital> hospitals = hospitalService.getAllHospitals();
        return ResponseEntity.ok(ApiResponse.success("Hospitals fetched successfully", hospitals));
    }
}
