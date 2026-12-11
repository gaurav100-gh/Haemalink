package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.BloodRequestDto;
import com.haemalink.backend.dto.BloodRequestPublicDto;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.service.BloodRequestService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/requests", "/api/blood-requests"})
public class BloodRequestController {

    private final BloodRequestService bloodRequestService;

    @Autowired
    public BloodRequestController(BloodRequestService bloodRequestService) {
        this.bloodRequestService = bloodRequestService;
    }

    @PostMapping({"", "/create"})
    public ResponseEntity<ApiResponse<BloodRequestPublicDto>> createBloodRequest(@Valid @RequestBody BloodRequestDto requestDto) {
        BloodRequest savedRequest = bloodRequestService.createBloodRequest(requestDto);
        return new ResponseEntity<>(
                ApiResponse.success("Emergency blood request broadcasted and recorded in HaemaLink registry", BloodRequestPublicDto.from(savedRequest)),
                HttpStatus.CREATED
        );
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<BloodRequestPublicDto>>> getAllRequests() {
        List<BloodRequestPublicDto> requests = bloodRequestService.getAllRequests().stream()
                .map(BloodRequestPublicDto::from)
                .toList();
        return ResponseEntity.ok(ApiResponse.success("Blood requests fetched successfully", requests));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<BloodRequestPublicDto>> getRequestById(@PathVariable Long id) {
        return bloodRequestService.getRequestById(id)
                .map(BloodRequestPublicDto::from)
                .map(dto -> ResponseEntity.ok(ApiResponse.success("Blood request found", dto)))
                .orElseGet(() -> new ResponseEntity<>(ApiResponse.error("Blood request not found with ID " + id), HttpStatus.NOT_FOUND));
    }
}
