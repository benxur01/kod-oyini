package uz.kodoyini.game;

import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;

/** ERROR kadrining {@code message} sarlavhasida xato kodi bo'ladi, ichki tafsilotlar chiqmaydi. */
class StompErrorHandler extends StompSubProtocolErrorHandler {

    private static final byte[] EMPTY = new byte[0];

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable error) {
        ErrorCode code = ErrorCode.INTERNAL;
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof ApiException e) {
                code = e.code();
            }
        }
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.ERROR);
        accessor.setMessage(code.name());
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(EMPTY, accessor.getMessageHeaders());
    }
}
