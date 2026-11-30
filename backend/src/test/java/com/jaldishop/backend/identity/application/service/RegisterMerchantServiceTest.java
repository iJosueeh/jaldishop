package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.command.RegisterMerchantCommand;
import com.jaldishop.backend.identity.application.port.StoreProvisioning;
import com.jaldishop.backend.identity.application.port.StoreProvisioningData;
import com.jaldishop.backend.identity.application.result.AuthResult;

import com.jaldishop.backend.identity.domain.model.Role;
import com.jaldishop.backend.identity.domain.enums.RoleName;
import com.jaldishop.backend.identity.domain.repository.RoleRepository;
import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.identity.infrastructure.security.JwtService;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RegisterMerchantServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private StoreProvisioning storeProvisioning;

    @Mock
    private JwtService jwtService;

    private RegisterMerchantService registerMerchantService;

    private final Role customerRole = new Role((short) 1, RoleName.CUSTOMER);
    private final Role merchantRole = new Role((short) 2, RoleName.MERCHANT);

    @BeforeEach
    void setUp() {
        registerMerchantService = new RegisterMerchantService(
                userRepository,
                roleRepository,
                passwordEncoder,
                storeProvisioning,
                jwtService
        );
    }

    @Test
    @DisplayName("Rechazar registro público directo sin verificación previa de correo")
    void rejectPublicDirectRegistrationWithoutEmailVerification() {
        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "nuevo@comercio.com",
                "password123",
                "Carlos",
                "Mendoza",
                "987654321",
                "Pastelería Dulce",
                "Repostería",
                "987654321",
                "Av. Principal 123",
                null, null, null,
                true,
                true,
                null, null, null,
                "Carlos Mendoza", "RUC_10", "10456789019", "RUS", false, BigDecimal.ZERO, true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("nuevo@comercio.com")).thenReturn(Optional.empty());

        BusinessRuleException exception = assertThrows(
                BusinessRuleException.class,
                () -> registerMerchantService.execute(command)
        );

        assertEquals("EMAIL_VERIFICATION_REQUIRED", exception.getCode());
        verify(userRepository, never()).save(any(User.class));
        verify(storeProvisioning, never()).provisionStore(any(StoreProvisioningData.class));
    }

    @Test
    @DisplayName("Registrar nuevo comerciante vía bypass administrativo creando usuario y tienda")
    void registerNewMerchantSuccessfully() {
        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "nuevo@comercio.com",
                "password123",
                "Carlos",
                "Mendoza",
                "987654321",
                "Pastelería Dulce",
                "Repostería",
                "987654321",
                "Av. Principal 123",
                null, null, null,
                true,
                true,
                null, null, null,
                "Carlos Mendoza", "RUC_10", "10456789019", "RUS", false, BigDecimal.ZERO, true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("nuevo@comercio.com")).thenReturn(Optional.empty());
        when(roleRepository.findByName(RoleName.CUSTOMER)).thenReturn(Optional.of(customerRole));
        when(passwordEncoder.encode("password123")).thenReturn("encoded-password");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(jwtService.generateToken(any(), anySet(), eq(0L))).thenReturn("mocked-jwt-token");

        AuthResult result = registerMerchantService.execute(command, true);

        assertNotNull(result);
        assertEquals("mocked-jwt-token", result.token());
        assertEquals("nuevo@comercio.com", result.email());
        assertEquals("Carlos Mendoza", result.fullName());
        assertTrue(result.roles().contains("MERCHANT"));
        assertTrue(result.roles().contains("CUSTOMER"));

        verify(userRepository).save(any(User.class));
        verify(storeProvisioning).provisionStore(any(StoreProvisioningData.class));
        verify(jwtService).generateToken(any(), anySet(), eq(0L));
    }

    @Test
    @DisplayName("Upgrade exitoso de cliente existente a comerciante con contraseña correcta")
    void upgradeExistingCustomerToMerchantSuccessfully() {
        User existingCustomer = User.create(
                "cliente@test.com",
                "hashed-password",
                "Ana",
                "Torres",
                "912345678",
                Set.of(customerRole)
        );

        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "cliente@test.com",
                "password123",
                "Ana",
                "Torres",
                "912345678",
                "Cafetería Express",
                "Cafetería",
                "912345678",
                "Calle Central 45",
                null, null, null,
                true,
                false,
                null, null, null,
                "Cafetería Express SAC", "RUC_20", "20100070970", "MYPE", true, new BigDecimal("18.00"), true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("cliente@test.com")).thenReturn(Optional.of(existingCustomer));
        when(passwordEncoder.matches("password123", "hashed-password")).thenReturn(true);
        when(jwtService.generateToken(any(), anySet(), eq(0L))).thenReturn("upgrade-jwt-token");

        AuthResult result = registerMerchantService.execute(command);

        assertNotNull(result);
        assertEquals("upgrade-jwt-token", result.token());
        assertEquals("cliente@test.com", result.email());
        assertTrue(result.roles().contains("MERCHANT"));
        assertTrue(result.roles().contains("CUSTOMER"));

        assertTrue(existingCustomer.hasRole(RoleName.MERCHANT));
        verify(storeProvisioning).provisionStore(any(StoreProvisioningData.class));
    }

    @Test
    @DisplayName("Lanzar excepción cuando el correo ya tiene el rol MERCHANT")
    void throwExceptionWhenExistingUserIsAlreadyMerchant() {
        User existingMerchant = User.create(
                "comerciante@test.com",
                "hashed-password",
                "Luis",
                "Rojas",
                "999888777",
                Set.of(customerRole, merchantRole)
        );

        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "comerciante@test.com",
                "password123",
                "Luis",
                "Rojas",
                "999888777",
                "Segunda Tienda",
                "Comercio",
                null,
                null,
                null, null, null,
                true,
                true,
                null, null, null,
                "Luis Rojas", "RUC_10", "10456789019", "RUS", false, BigDecimal.ZERO, true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("comerciante@test.com")).thenReturn(Optional.of(existingMerchant));

        ConflictException exception = assertThrows(
                ConflictException.class,
                () -> registerMerchantService.execute(command, true)
        );

        assertEquals("MERCHANT_ALREADY_EXISTS", exception.getCode());
        verify(userRepository, never()).save(any(User.class));
        verify(storeProvisioning, never()).provisionStore(any(StoreProvisioningData.class));
    }

    @Test
    @DisplayName("Lanzar BadCredentialsException cuando la contraseña de cliente existente no coincide")
    void throwExceptionWhenExistingCustomerPasswordDoesNotMatch() {
        User existingCustomer = User.create(
                "cliente@test.com",
                "hashed-password",
                "Ana",
                "Torres",
                "912345678",
                Set.of(customerRole)
        );

        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "cliente@test.com",
                "wrong-password",
                "Ana",
                "Torres",
                "912345678",
                "Café Ana",
                "Cafetería",
                null,
                null,
                null, null, null,
                true,
                true,
                null, null, null,
                "Ana Torres", "RUC_10", "10456789019", "RUS", false, BigDecimal.ZERO, true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("cliente@test.com")).thenReturn(Optional.of(existingCustomer));
        when(passwordEncoder.matches("wrong-password", "hashed-password")).thenReturn(false);

        BadCredentialsException exception = assertThrows(
                BadCredentialsException.class,
                () -> registerMerchantService.execute(command)
        );

        assertTrue(exception.getMessage().contains("contraseña"));
        verify(userRepository, never()).save(any(User.class));
        verify(storeProvisioning, never()).provisionStore(any(StoreProvisioningData.class));
    }

    @Test
    @DisplayName("Propagar excepción cuando CreateStoreService falla")
    void throwExceptionWhenCreateStoreFails() {
        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "nuevo@comercio.com",
                "password123",
                "Carlos",
                "Mendoza",
                "987654321",
                "Pastelería Dulce",
                "Repostería",
                null,
                null,
                null, null, null,
                true,
                true,
                null, null, null,
                "Carlos Mendoza", "RUC_10", "10456789019", "RUS", false, BigDecimal.ZERO, true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("nuevo@comercio.com")).thenReturn(Optional.empty());
        when(roleRepository.findByName(RoleName.CUSTOMER)).thenReturn(Optional.of(customerRole));
        when(passwordEncoder.encode("password123")).thenReturn("encoded-password");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        when(storeProvisioning.provisionStore(any(StoreProvisioningData.class)))
                .thenThrow(new ConflictException("STORE_SLUG_ALREADY_EXISTS", "El slug ya existe"));

        ConflictException exception = assertThrows(
                ConflictException.class,
                () -> registerMerchantService.execute(command, true)
        );

        assertEquals("STORE_SLUG_ALREADY_EXISTS", exception.getCode());
        verify(jwtService, never()).generateToken(any(), anySet(), eq(0L));
    }

    @Test
    @DisplayName("Mapear los 20 campos exactos de StoreProvisioningData con los defaults del registro")
    void provisionStoreWithExactlyTwentyMappedFields() {
        UUID categoryId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "nuevo@comercio.com",
                "password123",
                "Carlos",
                "Mendoza",
                "987654321",
                "Pastelería Dulce",
                "Repostería",
                "911111111",
                "Av. Principal 123",
                "Jr. Secundaria 456",
                new BigDecimal("-12.0464"),
                new BigDecimal("-77.0428"),
                true,
                false,
                "https://cdn/logo.png",
                "https://cdn/banner.png",
                Set.of(categoryId, storeCategoryId),
                "Pastelería Dulce SAC",
                "RUC_20",
                "20100070970",
                "MYPE",
                true,
                new BigDecimal("18.00"),
                true
        );

        when(roleRepository.findByName(RoleName.MERCHANT)).thenReturn(Optional.of(merchantRole));
        when(userRepository.findByEmail("nuevo@comercio.com")).thenReturn(Optional.empty());
        when(roleRepository.findByName(RoleName.CUSTOMER)).thenReturn(Optional.of(customerRole));
        when(passwordEncoder.encode("password123")).thenReturn("encoded-password");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(jwtService.generateToken(any(), anySet(), eq(0L))).thenReturn("mocked-jwt-token");

        registerMerchantService.execute(command, true);

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        UUID savedUserId = userCaptor.getValue().getId();

        ArgumentCaptor<StoreProvisioningData> dataCaptor =
                ArgumentCaptor.forClass(StoreProvisioningData.class);
        verify(storeProvisioning).provisionStore(dataCaptor.capture());
        StoreProvisioningData data = dataCaptor.getValue();

        // 1. ownerUserId: el usuario persistido por identity
        assertEquals(savedUserId, data.ownerUserId());
        // 2. name: storeName del formulario
        assertEquals("Pastelería Dulce", data.name());
        // 3. slug: null (lo resuelve CreateStoreService)
        assertNull(data.slug());
        // 4. description: businessType del formulario
        assertEquals("Repostería", data.description());
        // 5. contactPhone: fallback storeContactPhone (no vacío) en vez de phone
        assertEquals("911111111", data.contactPhone());
        // 6-7. address / addressReference
        assertEquals("Av. Principal 123", data.address());
        assertEquals("Jr. Secundaria 456", data.addressReference());
        // 8-9. latitude / longitude
        assertEquals(0, new BigDecimal("-12.0464").compareTo(data.latitude()));
        assertEquals(0, new BigDecimal("-77.0428").compareTo(data.longitude()));
        // 10-11. pickupEnabled / deliveryEnabled
        assertTrue(data.pickupEnabled());
        assertFalse(data.deliveryEnabled());
        // 12. deliveryFeeAmount: null por defecto en el registro
        assertNull(data.deliveryFeeAmount());
        // 13. deliveryFeeCurrency: literal "PEN"
        assertEquals("PEN", data.deliveryFeeCurrency());
        // 14. taxRate: literal 18.00
        assertEquals(0, new BigDecimal("18.00").compareTo(data.taxRate()));
        // 15-16. logoUrl / bannerUrl
        assertEquals("https://cdn/logo.png", data.logoUrl());
        assertEquals("https://cdn/banner.png", data.bannerUrl());
        // 17-18. instagramUrl / facebookUrl: null por defecto en el registro
        assertNull(data.instagramUrl());
        assertNull(data.facebookUrl());
        // 19. whatsappNumber: derivado del mismo contactPhone
        assertEquals(data.contactPhone(), data.whatsappNumber());
        // 20. categoryIds
        assertEquals(Set.of(categoryId, storeCategoryId), data.categoryIds());
        assertEquals("Pastelería Dulce SAC", data.legalBusinessName());
        assertEquals("RUC_20", data.taxIdType());
        assertEquals("20100070970", data.taxIdNumber());
        assertEquals("MYPE", data.taxRegime());
        assertTrue(data.canIssueInvoices());
        assertNotNull(data.sunatTermsAcceptedAt());
    }

    @Test
    @DisplayName("Rechaza registro público si no aceptó los términos SUNAT")
    void rejectRegistrationWhenSunatTermsNotAccepted() {
        RegisterMerchantCommand command = new RegisterMerchantCommand(
                "nuevo@comercio.com",
                "password123",
                "Carlos",
                "Mendoza",
                "987654321",
                "Pastelería Dulce",
                "Repostería",
                "911111111",
                "Av. Principal 123",
                null, null, null,
                true,
                true,
                null, null, null,
                "Carlos Mendoza", "RUC_10", "10456789019", "RUS", false, BigDecimal.ZERO, false
        );

        BusinessRuleException ex = assertThrows(
                BusinessRuleException.class,
                () -> registerMerchantService.execute(command)
        );
        assertEquals("SUNAT_TERMS_REQUIRED", ex.getCode());
        verify(storeProvisioning, never()).provisionStore(any());
    }
}
