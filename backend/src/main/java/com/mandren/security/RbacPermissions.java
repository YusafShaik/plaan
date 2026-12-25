package com.mandren.security;

import com.mandren.entity.Role;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Canonical granular action permissions used with Spring @PreAuthorize(hasAuthority(...)). */
public final class RbacPermissions {

    private RbacPermissions() {}

    public static final String MASTER_VIEW = "MASTER_VIEW";
    public static final String MASTER_EDIT = "MASTER_EDIT";

    public static final String PO_VIEW = "PO_VIEW";
    public static final String PO_CREATE = "PO_CREATE";
    public static final String PO_APPROVE = "PO_APPROVE";
    public static final String GRN_POST = "GRN_POST";

    public static final String INVENTORY_VIEW = "INVENTORY_VIEW";
    public static final String STOCK_ADJUST = "STOCK_ADJUST";
    public static final String STOCK_TRANSFER = "STOCK_TRANSFER";
    public static final String OPENING_STOCK_POST = "OPENING_STOCK_POST";

    public static final String MO_VIEW = "MO_VIEW";
    public static final String MO_CREATE = "MO_CREATE";
    public static final String MO_RELEASE = "MO_RELEASE";
    public static final String MO_CLOSE = "MO_CLOSE";
    public static final String MO_CANCEL = "MO_CANCEL";
    public static final String BOM_EDIT = "BOM_EDIT";

    public static final String SO_VIEW = "SO_VIEW";
    public static final String SO_CREATE = "SO_CREATE";
    public static final String SO_CONFIRM = "SO_CONFIRM";
    public static final String SO_CANCEL = "SO_CANCEL";
    public static final String DISPATCH_POST = "DISPATCH_POST";

    public static final String FINANCE_VIEW = "FINANCE_VIEW";
    public static final String INVOICE_CREATE = "INVOICE_CREATE";
    public static final String INVOICE_POST = "INVOICE_POST";
    public static final String PAYMENT_POST = "PAYMENT_POST";
    public static final String CREDIT_NOTE_POST = "CREDIT_NOTE_POST";
    public static final String EXPENSE_POST = "EXPENSE_POST";

    public static final String QUALITY_INSPECT = "QUALITY_INSPECT";
    public static final String MAINTENANCE_MANAGE = "MAINTENANCE_MANAGE";

    public static final String RECORD_DELETE = "RECORD_DELETE";
    public static final String TEAM_MANAGE = "TEAM_MANAGE";
    public static final String AUDIT_VIEW = "AUDIT_VIEW";

    public static final List<String> ALL = List.of(
            MASTER_VIEW, MASTER_EDIT,
            PO_VIEW, PO_CREATE, PO_APPROVE, GRN_POST,
            INVENTORY_VIEW, STOCK_ADJUST, STOCK_TRANSFER, OPENING_STOCK_POST,
            MO_VIEW, MO_CREATE, MO_RELEASE, MO_CLOSE, MO_CANCEL, BOM_EDIT,
            SO_VIEW, SO_CREATE, SO_CONFIRM, SO_CANCEL, DISPATCH_POST,
            FINANCE_VIEW, INVOICE_CREATE, INVOICE_POST, PAYMENT_POST, CREDIT_NOTE_POST, EXPENSE_POST,
            QUALITY_INSPECT, MAINTENANCE_MANAGE,
            RECORD_DELETE, TEAM_MANAGE, AUDIT_VIEW
    );

    private static final Set<String> VALID_SET = Set.copyOf(ALL);

    private static final List<String> MANAGER_DEFAULTS = ALL.stream()
            .filter(p -> !TEAM_MANAGE.equals(p))
            .toList();

    private static final List<String> OPERATOR_DEFAULTS = List.of(
            MASTER_VIEW, PO_VIEW, INVENTORY_VIEW, MO_VIEW, MO_CREATE, SO_VIEW, FINANCE_VIEW,
            QUALITY_INSPECT, MAINTENANCE_MANAGE
    );

    private static final List<String> USER_DEFAULTS = List.of(
            MASTER_VIEW, PO_VIEW, PO_CREATE, INVENTORY_VIEW,
            MO_VIEW, MO_CREATE, SO_VIEW, SO_CREATE,
            FINANCE_VIEW, INVOICE_CREATE, QUALITY_INSPECT, MAINTENANCE_MANAGE
    );

    public static List<String> normalize(Collection<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        Set<String> clean = new LinkedHashSet<>();
        for (String item : raw) {
            if (item == null || item.isBlank()) continue;
            String code = item.trim().toUpperCase();
            if (!VALID_SET.contains(code)) {
                throw new IllegalArgumentException("Unsupported permission code: " + item);
            }
            clean.add(code);
        }
        return List.copyOf(clean);
    }

    public static List<String> defaultsForSystemRole(Role role) {
        if (role == null) return List.of();
        return switch (role) {
            case ROLE_PLATFORM_ADMIN, ROLE_ORG_ADMIN, ROLE_ADMIN -> ALL;
            case ROLE_MANAGER -> MANAGER_DEFAULTS;
            case ROLE_OPERATOR -> OPERATOR_DEFAULTS;
            case ROLE_USER -> USER_DEFAULTS;
        };
    }
}
