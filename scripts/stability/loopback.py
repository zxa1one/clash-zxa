"""Offline test for the patched core. The controller, client and peers are private fixtures."""
import json
import os
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path


def listener():
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    sock.listen()
    sock.settimeout(8)
    return sock


def run(core, variant):
    with tempfile.TemporaryDirectory(prefix="zxa", dir="/private/tmp" if sys.platform=="darwin" else "/tmp") as temp:
        base = Path(temp)
        control = str(base / "ctl")
        peer = listener()
        local = listener()
        port = local.getsockname()[1]
        local.close()
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-subj","/CN=localhost",
                        "-keyout",str(base/"key"),"-out",str(base/"cert"),"-days","1"],
                       check=True, capture_output=True)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(base/"cert",base/"key")
        # The TLS fixture is deliberately untrusted. No trust settings are changed.
        env = dict(os.environ,HOME=temp)
        name = "localhost" if variant == "entry403" else "bad.invalid"
        observed = []
        def serve():
            while True:
                try:
                    c,_ = peer.accept()
                except OSError:
                    return
                observed.append(c)
                if len(observed)==1:  # Hold the initial HEAD check until both business attempts finish.
                    continue
                def handle(s):
                    try:
                        s.settimeout(4)
                        if variant=="entry403":
                            with s:
                                s.recv(4096)
                                s.sendall(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n")
                        else:
                            with tls.wrap_socket(s,server_side=True):
                                pass
                    except OSError:
                        pass
                threading.Thread(target=handle,args=(c,),daemon=True).start()
        threading.Thread(target=serve,daemon=True).start()
        cfg={"mixed-port":port,"mode":"rule","external-controller-unix":control,
             "proxies":[{"name":"fixture","type":"vless","server":"127.0.0.1","port":peer.getsockname()[1],
                         "uuid":"2153eda3-f3a0-48a5-a0b6-fada970b90b3","network":"ws","udp":True,
                         "tls":variant!="entry403","servername":name}],
             "proxy-groups":[{"name":"guard","type":"fallback","proxies":["fixture"],"url":"http://127.0.0.1:9/",
                              "interval":30,"timeout":4000,"zxa-stability":True,"empty-fallback":"REJECT"},
                             {"name":"outer","type":"select","proxies":["guard"]}],
             "rules":["DOMAIN,fixture.invalid,outer","MATCH,REJECT"]}
        (base/"config.yaml").write_text(json.dumps(cfg))
        log = (base/"run.log").open("w")
        proc=subprocess.Popen([core,"-d",temp],env=env,stdout=log,stderr=log)
        def inspect():
            data=subprocess.check_output(["curl","--max-time","2","-fsS","--unix-socket",control,
                                          "http://localhost/proxies"],stderr=subprocess.DEVNULL)
            return json.loads(data)["proxies"]["guard"]
        try:
            for _ in range(300):
                if os.path.exists(control):
                    try:
                        if inspect().get("zxa"): break
                    except (subprocess.CalledProcessError,KeyError):
                        pass
                if proc.poll() is not None: break
                time.sleep(0.01)
            for _ in range(150):
                if observed: break
                time.sleep(0.01)
            assert len(observed)==1
            for _ in range(2):
                with socket.create_connection(("127.0.0.1",port),timeout=4) as s:
                    s.sendall(b"CONNECT fixture.invalid:443 HTTP/1.1\r\nHost: fixture.invalid:443\r\n\r\n")
                    assert b"200" in s.recv(1024)
                    s.sendall(b"fixture")
                    try:
                        assert not s.recv(1024)
                    except ConnectionResetError:
                        pass
            group=inspect()
            stats=group["zxa"]
            assert group["now"]=="REJECT",group
            assert stats["connections"]==2 and stats["attempts"]==1,stats
            assert stats["isolated"][0]["reason"]==variant,stats
            assert len(observed)==2,len(observed)
            print(variant,stats, "physical sockets including initial check",len(observed))
        except Exception:
            log.flush()
            print((base/"run.log").read_text()[-1500:])
            raise
        finally:
            proc.terminate()
            proc.wait(timeout=6)
            peer.close()
            for conn in observed:conn.close()
            log.close()


for case in ("certificate","entry403"):
    run(os.path.abspath(sys.argv[1]),case)
