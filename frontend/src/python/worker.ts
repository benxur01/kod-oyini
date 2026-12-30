/// <reference lib="webworker" />
import type { PyodideAPI } from 'pyodide';
import { lockDown } from './lockdown';
import type { RunRequest, WorkerMessage } from './protocol';

declare const __PYODIDE_URL__: string;
declare const self: DedicatedWorkerGlobalScope;

/** O'quvchi kodini cheklab ishga tushiradi: qadamlar soni va vaqt, alohida vaqtinchalik papka, chiqish 4000 belgi. */
const RUNNER = `
import io,os,sys,time,contextlib,tempfile,traceback,json
class Stop(BaseException): pass
def guard():
    n=[0]
    end=time.monotonic()+2
    def tr(frame,event,arg):
        n[0]+=1
        if n[0]>300000 or (n[0]%500==0 and time.monotonic()>end): raise Stop()
        return tr
    return tr
def run(src,full):
    os.chdir(tempfile.mkdtemp())
    buf=io.StringIO()
    err=""
    line=0
    try:
        compile(src,"kod","exec")
        obj=compile(full,"kod","exec")
        with contextlib.redirect_stdout(buf):
            sys.settrace(guard())
            try:
                exec(obj,{"__name__":"__main__"})
            finally:
                sys.settrace(None)
    except Stop:
        err="Kod juda uzoq ishladi. Cheksiz sikl yo'qmi?"
    except SyntaxError as e:
        line=e.lineno or 0
        err="%s: %s"%(type(e).__name__,e.msg)
    except BaseException as e:
        err=traceback.format_exception_only(type(e),e)[-1].strip()
        ln=[f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename=="kod"]
        if ln: line=ln[-1]
    return json.dumps({"output":buf.getvalue()[:4000],"error":err,"line":line})
`;

const send = (message: WorkerMessage) => self.postMessage(message);

async function load(): Promise<(source: string, full: string) => string> {
  const base = new URL(__PYODIDE_URL__, self.location.origin).href;
  const finish = lockDown(self, base);
  const { loadPyodide } = await import(/* @vite-ignore */ `${base}pyodide.mjs`) as typeof import('pyodide');
  const python: PyodideAPI = await loadPyodide({ indexURL: base });
  finish();
  python.runPython(RUNNER);
  return python.globals.get('run') as (source: string, full: string) => string;
}

const ready = load();
ready.then(() => send({ type: 'ready' }), (error: unknown) => send({ type: 'failed', reason: String(error) }));

self.onmessage = async (event: MessageEvent<RunRequest>) => {
  const run = await ready;
  send({ type: 'result', result: JSON.parse(run(event.data.source, event.data.full)) });
};
