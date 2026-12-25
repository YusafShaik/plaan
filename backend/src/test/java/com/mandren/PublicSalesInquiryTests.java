package com.mandren;

import org.junit.jupiter.api.Test;
import com.mandren.controller.PublicSalesInquiryController;
import com.mandren.dto.request.CreateSalesInquiryRequest;
import com.mandren.entity.PlatformSalesInquiry;
import com.mandren.repository.PlatformSalesInquiryRepository;
import com.mandren.service.impl.PlatformSalesInquiryServiceImpl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PublicSalesInquiryTests {

    @Test
    void acceptsContactFormFieldsAndReturnsOnlyAReceipt() {
        var repository = mock(PlatformSalesInquiryRepository.class);
        when(repository.save(any(PlatformSalesInquiry.class))).thenAnswer(call -> call.getArgument(0));
        var controller = new PublicSalesInquiryController(new PlatformSalesInquiryServiceImpl(repository));

        var request = new CreateSalesInquiryRequest();
        request.setFullName("Example Operator");
        request.setWorkEmail("OPERATOR@example.test");
        request.setCompany("Example Company");
        request.setNotes("  Requesting a product demo.  ");

        var body = controller.submitInquiry(request).getBody();

        var captured = org.mockito.ArgumentCaptor.forClass(PlatformSalesInquiry.class);
        verify(repository).save(captured.capture());
        var inquiry = captured.getValue();
        assertEquals("operator@example.test", inquiry.getWorkEmail());
        assertEquals("Requesting a product demo.", inquiry.getNotes());
        assertNull(inquiry.getWorkflow());
        assertNull(inquiry.getTeamSize());
        assertTrue(body.success());
        assertNull(body.data());
    }
}
