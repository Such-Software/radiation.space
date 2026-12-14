"""Compile a separately named observer model against the Geant4 bundled by geant4_pybind."""
import argparse
import hashlib
from pathlib import Path
import shlex
import subprocess
import tempfile

SOURCE_SHA = '961aba7af7ee4b57b044696e41a1cafc36ff67e3afc203a406e0d524d87c94fb'


def build(source, build_dir, output):
    model = source / 'source/processes/hadronic/models/binary_cascade/src/G4BinaryLightIonReaction.cc'
    if hashlib.sha256(model.read_bytes()).hexdigest() != SOURCE_SHA:
        raise ValueError("Expected pristine Geant4 v11.4.1 Binary Light Ion Cascade source")
    text = model.read_text()
    # Observe the candidate that survived Propagate, with no new random draws.
    for anchor, insert in [
        ('G4double timePrimary = aTrack.GetGlobalTime();', 'sample = {};'),
        ('if ( ! result )\n         {\n            delete target3dNucleus;',
         'if (result) sample = {aX/fermi, aY/fermi, tryCount, 0};'),
        ('\n\treturn &theResult;\n}', 'if (theResult.GetStatusChange()==stopAndKill) sample.count=theResult.GetNumberOfSecondaries();'),
    ]:
        if text.count(anchor) != 1:
            raise ValueError(f"Expected one observation point at {anchor!r}")
        text = text.replace(anchor, insert+'\n'+anchor)
    config = build_dir / 'source/global/include/G4GlobalConfig.hh'
    if '#define G4MULTITHREADED' not in config.read_text():
        raise ValueError("Configure Geant4 with GEANT4_BUILD_MULTITHREADED=ON to match the wheel")
    flags = build_dir / 'source/CMakeFiles/G4processes_hadronic.dir/flags.make'
    includes = next(line.split(' = ', 1)[1] for line in flags.read_text().splitlines()
                    if line.startswith('CXX_INCLUDES = '))
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'observed.cc'
        path.write_text('''struct Sample {double x,y; int attempts,count;};
static thread_local Sample sample;
#define G4BinaryLightIonReaction ObservedLightIonReaction
''' + text + '\n#undef G4BinaryLightIonReaction\n' + Path(__file__).with_name('register.inc').read_text())
        subprocess.run(['clang++','-std=c++17','-O3','-DNDEBUG',
                        '-bundle','-undefined','dynamic_lookup',*shlex.split(includes),
                        str(path),'-o',str(output)],check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('source','build_dir','output'):
        parser.add_argument(arg,type=Path)
    args = parser.parse_args()
    build(args.source,args.build_dir,args.output)
