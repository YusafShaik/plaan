package com.mandren.service.support;

import com.mandren.entity.ItemTrackingMode;
import com.mandren.entity.OrganizationConfig;

import java.time.LocalDate;
import java.util.Locale;

public final class LotTrackingSupport {

    private LotTrackingSupport() {}

    public static String mode(OrganizationConfig.FlowPolicies policies) {
        if (policies == null || policies.getLotTracking() == null || policies.getLotTracking().isBlank()) {
            return "NONE";
        }
        return policies.getLotTracking().trim().toUpperCase(Locale.ROOT);
    }

    public static boolean isEnabled(OrganizationConfig.FlowPolicies policies) {
        return !"NONE".equals(mode(policies));
    }

    public static boolean isRequired(OrganizationConfig.FlowPolicies policies) {
        return "REQUIRED".equals(mode(policies));
    }

    public static String normalizeLotCode(String lotCode) {
        if (lotCode == null || lotCode.isBlank()) {
            return null;
        }
        return lotCode.trim().toUpperCase(Locale.ROOT);
    }

    public static void requireForItem(
            ItemTrackingMode itemMode,
            OrganizationConfig.FlowPolicies policies,
            String lotCode,
            LocalDate expiryDate,
            String contextLabel) {
        if (itemMode == null) {
            requireLotIfNeeded(policies, lotCode, expiryDate, contextLabel);
            return;
        }
        switch (itemMode) {
            case LOT -> {
                if (normalizeLotCode(lotCode) == null) {
                    throw new IllegalArgumentException(
                            "Lot / batch code is required for " + contextLabel + ".");
                }
            }
            case EXPIRY -> {
                if (expiryDate == null) {
                    throw new IllegalArgumentException(
                            "Expiry date is required for " + contextLabel + ".");
                }
            }
            case LOT_EXPIRY -> {
                if (normalizeLotCode(lotCode) == null) {
                    throw new IllegalArgumentException(
                            "Lot / batch code is required for " + contextLabel + ".");
                }
                if (expiryDate == null) {
                    throw new IllegalArgumentException(
                            "Expiry date is required for " + contextLabel + ".");
                }
            }
            case NONE, OPTIONAL, SERIAL -> {
                // No mandatory lot/expiry requirement
            }
        }
    }

    public static void requireLotIfNeeded(
            OrganizationConfig.FlowPolicies policies,
            String lotCode,
            LocalDate expiryDate,
            String contextLabel) {
        if (!isRequired(policies)) {
            return;
        }
        if (normalizeLotCode(lotCode) == null) {
            throw new IllegalArgumentException(
                    "Lot / batch code is required for " + contextLabel + " (lot tracking is REQUIRED).");
        }
    }
}
