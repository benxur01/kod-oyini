package uz.kodoyini.common;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

@Component
public class ClientIp {

    private final boolean trustProxy;

    public ClientIp(AppProperties properties) {
        this.trustProxy = properties.trustProxy();
    }

    /**
     * X-Forwarded-For ni istalgan mijoz o'zi yozib yuborishi mumkin, shuning uchun u faqat ishonchli proksi
     * yoqilganda o'qiladi va undan ham faqat oxirgi (proksi o'zi qo'shgan) manzil olinadi.
     */
    public String of(HttpServletRequest request) {
        if (trustProxy) {
            String header = request.getHeader("X-Forwarded-For");
            if (header != null && !header.isBlank()) {
                return header.substring(header.lastIndexOf(',') + 1).strip();
            }
        }
        return request.getRemoteAddr();
    }
}
