package uz.kodoyini.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * So'rov tanasi hajmini cheklaydi: Tomcat JSON uchun o'zi cheklamaydi. Kirish tekshirilgandan keyin ishlaydi
 * (SecurityConfig): katta tana faqat o'qituvchining savollar so'rovida o'qiladi.
 */
public class BodyLimitFilter extends OncePerRequestFilter {

    /** Kirish, ro'yxatdan o'tish, PIN. */
    static final int GUEST_LIMIT = 16 * 1024;
    /** 10 000 belgili kod JSON da eng ko'pi bilan 60 KB (\\uXXXX). */
    static final int PLAYER_LIMIT = 64 * 1024;
    static final int TEACHER_LIMIT = 128 * 1024;
    /** Savolda 20 tagacha yashirin test bo'ladi. */
    static final int QUIZ_LIMIT = 2 * 1024 * 1024;

    private final Problems problems;
    private final String teacherRole;

    public BodyLimitFilter(Problems problems, String teacherRole) {
        this.problems = problems;
        this.teacherRole = teacherRole;
    }

    private int limitOf(HttpServletRequest request) {
        Authentication user = SecurityContextHolder.getContext().getAuthentication();
        if (user == null || user instanceof AnonymousAuthenticationToken) {
            return GUEST_LIMIT;
        }
        if (user.getAuthorities().stream().noneMatch(a -> teacherRole.equals(a.getAuthority()))) {
            return PLAYER_LIMIT;
        }
        return request.getRequestURI().startsWith("/api/quizzes/") ? QUIZ_LIMIT : TEACHER_LIMIT;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        int limit = limitOf(request);
        if (request.getContentLengthLong() > limit) {
            problems.write(response, ErrorCode.PAYLOAD_TOO_LARGE);
            return;
        }
        if (request.getHeader("Transfer-Encoding") == null) {
            chain.doFilter(request, response);
            return;
        }
        // Hajmi oldindan aytilmagan (chunked) so'rov: chegaragacha o'qib ko'ramiz.
        byte[] body = request.getInputStream().readNBytes(limit + 1);
        if (body.length > limit) {
            problems.write(response, ErrorCode.PAYLOAD_TOO_LARGE);
            return;
        }
        chain.doFilter(new BufferedRequest(request, body), response);
    }

    private static final class BufferedRequest extends HttpServletRequestWrapper {

        private final ByteArrayInputStream body;

        BufferedRequest(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = new ByteArrayInputStream(body);
        }

        @Override
        public ServletInputStream getInputStream() {
            return new ServletInputStream() {
                @Override
                public int read() {
                    return body.read();
                }

                @Override
                public int read(byte[] b, int off, int len) {
                    return body.read(b, off, len);
                }

                @Override
                public boolean isFinished() {
                    return body.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException();
                }
            };
        }
    }
}
