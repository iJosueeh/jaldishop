package com.jaldishop.backend.identity.web.controller;

import com.jaldishop.backend.identity.application.service.CancelEmailChangeService;
import com.jaldishop.backend.identity.application.service.GetMyProfileService;
import com.jaldishop.backend.identity.application.service.RequestEmailChangeService;
import com.jaldishop.backend.identity.application.service.ResendEmailChangeService;
import com.jaldishop.backend.identity.application.service.UpdateProfileService;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.GlobalExceptionHandler;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.time.Duration;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UserEmailChangeControllerTest {

    @Mock
    private GetMyProfileService getMyProfileService;
    @Mock
    private UpdateProfileService updateProfileService;
    @Mock
    private RequestEmailChangeService requestEmailChangeService;
    @Mock
    private ResendEmailChangeService resendEmailChangeService;
    @Mock
    private CancelEmailChangeService cancelEmailChangeService;
    @Mock
    private RateLimits rateLimits;
    @Mock
    private ClientIpResolver clientIpResolver;

    private MockMvc mockMvc;
    private UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        JwtPrincipal principal = new JwtPrincipal(userId, Set.of("CUSTOMER"), 1L);

        UserController controller = new UserController(
                getMyProfileService,
                updateProfileService,
                requestEmailChangeService,
                resendEmailChangeService,
                cancelEmailChangeService,
                rateLimits,
                clientIpResolver
        );

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                    }

                    @Override
                    public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                                  NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                        return principal;
                    }
                })
                .build();
    }

    @Test
    void requestsEmailChangeAndReturnsPendingEmail() throws Exception {
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        when(requestEmailChangeService.execute(any())).thenReturn("nuevo@jaldishop.pe");

        mockMvc.perform(post("/api/v1/users/me/email-change")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"secret123\",\"newEmail\":\"nuevo@jaldishop.pe\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.pendingEmail").value("nuevo@jaldishop.pe"));

        verify(rateLimits).check("email-change-request", userId + ":127.0.0.1", 5, Duration.ofMinutes(15));
    }

    @Test
    void returns409WhenNewEmailAlreadyExists() throws Exception {
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        when(requestEmailChangeService.execute(any()))
                .thenThrow(new ConflictException("EMAIL_ALREADY_IN_USE", "Este correo electrónico no está disponible."));

        mockMvc.perform(post("/api/v1/users/me/email-change")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"secret123\",\"newEmail\":\"dup@jaldishop.pe\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void cancelsPendingEmailChange() throws Exception {
        mockMvc.perform(delete("/api/v1/users/me/email-change"))
                .andExpect(status().isNoContent());

        verify(cancelEmailChangeService).execute(userId);
    }
}
