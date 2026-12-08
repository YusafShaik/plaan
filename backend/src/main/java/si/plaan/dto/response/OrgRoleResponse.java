package si.plaan.dto.response;

import java.util.List;

public record OrgRoleResponse(
    Long id,
    String name,
    String description,
    String color,
    List<String> allowedModules,
    boolean active,
    long memberCount
) {}
