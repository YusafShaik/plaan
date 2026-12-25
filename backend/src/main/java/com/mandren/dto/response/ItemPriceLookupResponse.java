package com.mandren.dto.response;

import java.math.BigDecimal;

public record ItemPriceLookupResponse(
    Long itemId,
    Long customerId,
    Long priceListId,
    String priceListCode,
    BigDecimal unitPrice,
    boolean fromPriceList
) {}
