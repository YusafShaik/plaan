package si.plaan.service;

import si.plaan.dto.response.ApplyIndustryPackResponse;
import si.plaan.dto.response.IndustryPackSummaryResponse;

import java.util.List;

public interface IndustryPackService {

    List<IndustryPackSummaryResponse> listPacks();

    ApplyIndustryPackResponse applyPack(Long orgId, String packId);
}
