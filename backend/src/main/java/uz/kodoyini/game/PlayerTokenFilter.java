package uz.kodoyini.game;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.preauth.PreAuthenticatedAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/** X-Player-Token ni o'qiydi. Token noto'g'ri bo'lsa so'rov mehmon bo'lib davom etadi va 401 oladi. */
public class PlayerTokenFilter extends OncePerRequestFilter {

    private final PlayerAuth auth;

    public PlayerTokenFilter(PlayerAuth auth) {
        this.auth = auth;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String token = request.getHeader(PlayerAuth.HEADER);
        if (token != null && request.getHeader("Authorization") == null) {
            auth.authenticate(token).ifPresent(player -> {
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(new PreAuthenticatedAuthenticationToken(player, null,
                        AuthorityUtils.createAuthorityList("ROLE_" + PlayerAuth.ROLE)));
                SecurityContextHolder.setContext(context);
            });
        }
        chain.doFilter(request, response);
    }
}
