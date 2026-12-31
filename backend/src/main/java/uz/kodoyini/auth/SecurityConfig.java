package uz.kodoyini.auth;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import uz.kodoyini.common.BodyLimitFilter;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.Problems;
import uz.kodoyini.game.PlayerAuth;
import uz.kodoyini.game.PlayerTokenFilter;

@Configuration
class SecurityConfig {

    static final String TEACHER = "TEACHER";

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, JwtService jwt, PlayerAuth playerAuth, Problems problems) {
        AuthenticationEntryPoint unauthenticated = (request, response, e) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            problems.write(response, ErrorCode.UNAUTHENTICATED);
        };
        return http
                // Sessiya yo'q, cookie faqat refresh va logout da ishlatiladi, ularda Origin tekshiriladi.
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/auth/me").hasRole(TEACHER)
                        .requestMatchers(HttpMethod.POST, "/api/auth/**", "/api/games/join").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/games/pin/*", "/api/library/catalog").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/games/*/ready", "/api/games/*/submissions")
                        .hasRole(PlayerAuth.ROLE)
                        .requestMatchers(HttpMethod.GET, "/api/games/*/state").hasAnyRole(TEACHER, PlayerAuth.ROLE)
                        .requestMatchers("/api/**").hasRole(TEACHER)
                        // WebSocket da token STOMP CONNECT sarlavhasida keladi (StompAuthInterceptor).
                        .requestMatchers("/ws", "/actuator/health").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**").permitAll()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(o -> o
                        .bearerTokenResolver(SecurityConfig::bearerToken)
                        .authenticationEntryPoint(unauthenticated)
                        .jwt(j -> j.decoder(jwt).jwtAuthenticationConverter(token ->
                                new JwtAuthenticationToken(token, AuthorityUtils.createAuthorityList("ROLE_" + TEACHER)))))
                .addFilterBefore(new PlayerTokenFilter(playerAuth), AuthorizationFilter.class)
                .addFilterAfter(new BodyLimitFilter(problems, "ROLE_" + TEACHER), AuthorizationFilter.class)
                .exceptionHandling(e -> e
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler((request, response, denied) -> unauthenticated.commence(request, response, null)))
                .build();
    }

    /** Token kerak bo'lmagan so'rovda eskirgan Authorization sarlavhasi (masalan refresh paytida) xalaqit bermasin. */
    private static String bearerToken(HttpServletRequest request) {
        String path = request.getRequestURI();
        boolean open = path.equals("/api/games/join") || path.startsWith("/api/games/pin/")
                || path.equals("/api/library/catalog")
                || path.startsWith("/api/auth/") && !path.equals("/api/auth/me");
        return open ? null : RESOLVER.resolve(request);
    }

    private static final BearerTokenResolver RESOLVER = new DefaultBearerTokenResolver();
}
