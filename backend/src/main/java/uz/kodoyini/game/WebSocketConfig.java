package uz.kodoyini.game;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import uz.kodoyini.common.AppProperties;

@Configuration
@EnableWebSocketMessageBroker
class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private static final long HEARTBEAT = 10_000;

    private final StompAuthInterceptor auth;
    private final Sockets sockets;
    private final TaskScheduler scheduler;
    private final AppProperties properties;

    WebSocketConfig(StompAuthInterceptor auth, Sockets sockets,
            @Qualifier("taskScheduler") TaskScheduler scheduler, AppProperties properties) {
        this.auth = auth;
        this.sockets = sockets;
        this.scheduler = scheduler;
        this.properties = properties;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.setErrorHandler(new StompErrorHandler());
        registry.addEndpoint("/ws").setAllowedOrigins(properties.allowedOrigins().toArray(String[]::new));
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic", "/queue")
                .setHeartbeatValue(new long[] {HEARTBEAT, HEARTBEAT})
                .setTaskScheduler(scheduler);
        registry.setUserDestinationPrefix("/user");
        // Bitta mijozga hodisalar yuborilgan tartibda yetib boradi.
        registry.setPreservePublishOrder(true);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(auth);
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.interceptors(sockets.outboundFilter());
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.addDecoratorFactory(sockets::track);
        registration.setMessageSizeLimit(16 * 1024);
        registration.setSendTimeLimit(10_000);
    }
}
