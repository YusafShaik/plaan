package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import si.plaan.entity.SupplierQuote;

import java.util.List;
import java.util.Optional;

@Repository
public interface SupplierQuoteRepository extends JpaRepository<SupplierQuote, Long> {

    Optional<SupplierQuote> findByRfqIdAndSupplierId(Long rfqId, Long supplierId);

    List<SupplierQuote> findByRfqIdOrderByTotalLandedCostAscIdAsc(Long rfqId);
}
