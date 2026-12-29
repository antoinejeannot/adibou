// Create functions at the given addresses (if missing) and decompile them. Args: OUTFILE ADDR...
// @category Export
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.*;
import java.io.*;

public class DecompileAt extends GhidraScript {
    @Override
    public void run() throws Exception {
        String[] a = getScriptArgs();
        DecompInterface di = new DecompInterface();
        di.openProgram(currentProgram);
        try (PrintWriter pw = new PrintWriter(new FileWriter(a[0]))) {
            for (int i = 1; i < a.length; i++) {
                Address ad = toAddr(a[i]);
                Function f = getFunctionAt(ad);
                if (f == null) {
                    disassemble(ad);
                    f = createFunction(ad, null);
                }
                if (f == null) { pw.println("// cannot create function at " + a[i]); continue; }
                DecompileResults r = di.decompileFunction(f, 120, monitor);
                pw.println("// ==== " + f.getName() + " @ " + f.getEntryPoint());
                pw.println(r != null && r.decompileCompleted() ? r.getDecompiledFunction().getC() : "// failed");
            }
        }
    }
}
