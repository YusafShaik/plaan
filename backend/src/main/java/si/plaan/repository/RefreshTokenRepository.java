package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import si.plaan.entity.RefreshToken;

import java.util.List;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    List<RefreshToken> findByFamilyIdAndRevokedAtIsNull(String familyId);

    List<RefreshToken> findByUserIdAndRevokedAtIsNull(Long userId);
}
