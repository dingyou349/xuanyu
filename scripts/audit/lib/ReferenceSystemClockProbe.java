import java.io.InputStream;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Map;
import java.util.TimeZone;
import java.util.TreeMap;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import org.springframework.asm.ClassReader;
import org.springframework.asm.ClassVisitor;
import org.springframework.asm.ClassWriter;
import org.springframework.asm.MethodVisitor;
import org.springframework.asm.Opcodes;
import boundless.spring.help.interceptor.TransData;

public class ReferenceSystemClockProbe extends ClassLoader {
    private static final String CONTROLLER = "spacex.basecomm.controller.SystemController";
    private static long instant;

    public static Calendar sampleCalendar() {
        Calendar calendar = Calendar.getInstance();
        calendar.setTimeInMillis(instant);
        return calendar;
    }

    public static long sampleMillis() {
        return instant;
    }

    private Class<?> withFixedClock() throws Exception {
        try (InputStream original = getResourceAsStream(CONTROLLER.replace('.', '/') + ".class")) {
            ClassReader reader = new ClassReader(original);
            ClassWriter writer = new ClassWriter(reader, 0);
            int[] swaps = new int[2];
            reader.accept(new ClassVisitor(Opcodes.ASM7, writer) {
                @Override
                public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] exceptions) {
                    return new MethodVisitor(Opcodes.ASM7, super.visitMethod(access, name, desc, sig, exceptions)) {
                        @Override
                        public void visitMethodInsn(int op, String owner, String method, String desc, boolean iface) {
                            if (op == Opcodes.INVOKESTATIC && owner.equals("java/util/Calendar")
                                    && method.equals("getInstance") && desc.equals("()Ljava/util/Calendar;")) {
                                owner = "ReferenceSystemClockProbe";
                                method = "sampleCalendar";
                                swaps[0]++;
                            } else if (op == Opcodes.INVOKESTATIC && owner.equals("java/lang/System")
                                    && method.equals("currentTimeMillis") && desc.equals("()J")) {
                                owner = "ReferenceSystemClockProbe";
                                method = "sampleMillis";
                                swaps[1]++;
                            }
                            super.visitMethodInsn(op, owner, method, desc, iface);
                        }
                    };
                }
            }, 0);
            if (!Arrays.equals(swaps, new int[]{2, 2})) {
                throw new AssertionError("Unexpected clock calls " + Arrays.toString(swaps));
            }
            byte[] bytes = writer.toByteArray();
            return defineClass(CONTROLLER, bytes, 0, bytes.length);
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 1 && args[0].equals("--zone")) {
            System.out.println(TimeZone.getDefault().getID());
            return;
        }
        Class<?> controller = new ReferenceSystemClockProbe().withFixedClock();
        Object instance = controller.getConstructor().newInstance();
        Class<?>[] web = {HttpServletRequest.class, HttpServletResponse.class};
        Object[] empty = {null, null};
        for (String value : args) {
            instant = Long.parseLong(value);
            Object millis = controller.getMethod("time", web).invoke(instance, empty);
            controller.getMethod("timeJson", web).invoke(instance, empty);
            if (!millis.equals(instant) || !millis.equals(TransData.getResponse("Time"))) {
                throw new AssertionError("Unexpected epoch");
            }
            TransData.clearThreadContext();
            controller.getMethod("timeDetail", web).invoke(instance, empty);
            Map<?, ?> detail = (Map<?, ?>) TransData.getResponseData();
            System.out.println("FIX " + TimeZone.getDefault().getID() + " " + value + " "
                    + new TreeMap<>(detail) + " " + controller.getMethod("prevmonth").invoke(instance));
            TransData.clearThreadContext();
        }
    }
}
