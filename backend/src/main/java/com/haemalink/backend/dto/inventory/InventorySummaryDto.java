package com.haemalink.backend.dto.inventory;

import com.haemalink.backend.dto.analytics.GroupCountDto;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * High-level aggregated summary across all blood bank inventories.
 */
public class InventorySummaryDto {

    private long totalBatches;
    private long totalAvailableUnits;
    private long expiringSoonBatches;
    private long expiredBatches;
    private long lowStockBatches;

    private List<GroupCountDto> unitsByBloodGroup = new ArrayList<>();
    private List<GroupCountDto> unitsByComponentType = new ArrayList<>();
    private List<GroupCountDto> unitsByHospital = new ArrayList<>();

    private LocalDateTime generatedAt = LocalDateTime.now();

    public InventorySummaryDto() {
    }

    public long getTotalBatches() {
        return totalBatches;
    }

    public void setTotalBatches(long totalBatches) {
        this.totalBatches = totalBatches;
    }

    public long getTotalAvailableUnits() {
        return totalAvailableUnits;
    }

    public void setTotalAvailableUnits(long totalAvailableUnits) {
        this.totalAvailableUnits = totalAvailableUnits;
    }

    public long getExpiringSoonBatches() {
        return expiringSoonBatches;
    }

    public void setExpiringSoonBatches(long expiringSoonBatches) {
        this.expiringSoonBatches = expiringSoonBatches;
    }

    public long getExpiredBatches() {
        return expiredBatches;
    }

    public void setExpiredBatches(long expiredBatches) {
        this.expiredBatches = expiredBatches;
    }

    public long getLowStockBatches() {
        return lowStockBatches;
    }

    public void setLowStockBatches(long lowStockBatches) {
        this.lowStockBatches = lowStockBatches;
    }

    public List<GroupCountDto> getUnitsByBloodGroup() {
        return unitsByBloodGroup;
    }

    public void setUnitsByBloodGroup(List<GroupCountDto> unitsByBloodGroup) {
        this.unitsByBloodGroup = unitsByBloodGroup;
    }

    public List<GroupCountDto> getUnitsByComponentType() {
        return unitsByComponentType;
    }

    public void setUnitsByComponentType(List<GroupCountDto> unitsByComponentType) {
        this.unitsByComponentType = unitsByComponentType;
    }

    public List<GroupCountDto> getUnitsByHospital() {
        return unitsByHospital;
    }

    public void setUnitsByHospital(List<GroupCountDto> unitsByHospital) {
        this.unitsByHospital = unitsByHospital;
    }

    public LocalDateTime getGeneratedAt() {
        return generatedAt;
    }

    public void setGeneratedAt(LocalDateTime generatedAt) {
        this.generatedAt = generatedAt;
    }
}
