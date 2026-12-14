"""Collect offset and final products from the same inelastic step, in a fresh serial process."""
import ctypes
import sys
import os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build_reactions import simulate, write


class Sample(ctypes.Structure):
    _fields_ = [('x',ctypes.c_double), ('y',ctypes.c_double),
                ('attempts',ctypes.c_int), ('count',ctypes.c_int)]


class Observer:
    def install(self,g,projectile):
        self.engine=ctypes.CDLL(g.__file__,mode=ctypes.RTLD_GLOBAL)
        self.api=ctypes.CDLL(sys.argv[1])
        self.api.take_sample.restype=Sample
        if self.api.observe(int(projectile=='He4'))!=1:
            raise RuntimeError('Expected one Binary Light Ion Cascade slot')

    def record(self,event):
        value=self.api.take_sample()
        if not value.count or event['continued'] or len(event['products'])!=value.count or not 1<=value.attempts<=150:
            raise ValueError(f"Missing offset or inconsistent final state at {event['id']}: "
                             f"{value.count} vs {len(event['products'])} products, {value.attempts} attempts")
        event['offsetFm']=[value.x,value.y]
        event['attempts']=value.attempts


if __name__=='__main__':
    run,version=simulate(sys.argv[2],float(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),Observer())
    write(Path(sys.argv[6]),dict(run=run,engine=version))
    sys.stdout.flush()
    os._exit(0)
