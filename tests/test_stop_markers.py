import importlib.util
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

import orjson
import osmium
import shapely as geo

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'scripts' / 'build-stop-markers.py'
spec = importlib.util.spec_from_file_location('stop_markers', SCRIPT)
markers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(markers)

OSM = """<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6">
  <node id="1" lat="49.0088" lon="8.4165"/>
  <node id="2" lat="49.0092" lon="8.4175"/>
  <node id="11" lat="49.0089" lon="8.4168">
    <tag k="railway" v="signal"/>
    <tag k="railway:signal:stop" v="DE-BOStrab:sh7"/>
    <tag k="railway:signal:stop:caption" v="NF"/>
    <tag k="railway:signal:direction" v="forward"/>
    <tag k="railway:signal:position" v="right"/>
    <tag k="railway:signal:main" v="DE-BOStrab:f"/>
  </node>
  <node id="12" lat="49.0090" lon="8.4170">
    <tag k="public_transport" v="stop_position"/>
    <tag k="tram" v="yes"/>
    <tag k="light_rail" v="no"/>
    <tag k="ref:IFOPT" v="de:08212:1001:1:1"/>
    <tag k="level" v="-2"/>
  </node>
  <node id="13" lat="49.0091" lon="8.4172">
    <tag k="public_transport" v="stop_position"/>
    <tag k="tram" v="no"/>
    <tag k="light_rail" v="yes"/>
  </node>
  <node id="14" lat="49.0091" lon="8.4173">
    <tag k="public_transport" v="stop_position"/>
    <tag k="tram" v="yes"/>
    <tag k="light_rail" v="yes"/>
  </node>
  <node id="15" lat="49.0091" lon="8.4174">
    <tag k="public_transport" v="stop_position"/>
    <tag k="bus" v="yes"/>
  </node>
  <node id="16" lat="49.0090" lon="8.4171">
    <tag k="railway" v="signal"/>
    <tag k="railway:signal:stop" v="DE-ESO:ne5"/>
    <tag k="railway:signal:direction" v="backward"/>
    <tag k="railway:signal:position" v="left"/>
  </node>
  <node id="17" lat="51.0" lon="8.0">
    <tag k="railway:signal:stop" v="DE-BOStrab:sh7"/>
  </node>
  <node id="18" lat="49.0091" lon="8.4174">
    <tag k="public_transport" v="stop_position"/>
    <tag k="tram" v="no"/>
    <tag k="train" v="yes"/>
    <tag k="description" v="regional"/>
    <tag k="railway:track_ref" v="1"/>
  </node>
  <way id="100">
    <nd ref="1"/><nd ref="11"/><nd ref="12"/><nd ref="13"/>
    <nd ref="16"/><nd ref="2"/>
    <tag k="railway" v="tram"/>
    <tag k="tunnel" v="yes"/>
    <tag k="layer" v="-2"/>
    <tag k="oneway" v="yes"/>
  </way>
</osm>
"""


class StopMarkerImportTest(unittest.TestCase):
    def test_extract_and_check_pbf_survey(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'fixture.osm'
            source.write_text(OSM, encoding='utf-8')
            pbf = root / 'karlsruhe.osm.pbf'
            writer = osmium.SimpleWriter(str(pbf))
            for obj in osmium.FileProcessor(str(source)):
                if obj.is_node():
                    writer.add_node(obj)
                elif obj.is_way():
                    writer.add_way(obj)
            writer.close()
            for district in markers.DISTRICTS[1:]:
                shutil.copyfile(pbf, root / (district + '.osm.pbf'))

            output = root / 'markers.json'
            subprocess.run([sys.executable, str(SCRIPT), str(root), '--output', str(output)],
                           cwd=ROOT, check=True, capture_output=True, text=True)
            subprocess.run([sys.executable, str(SCRIPT), '--check', '--output', str(output)],
                           cwd=ROOT, check=True, capture_output=True, text=True)
            data = orjson.loads(output.read_bytes())
            self.assertEqual(len(data['extracts']), 5)
            self.assertEqual(data['extracts'][0]['file'], 'karlsruhe.osm.pbf')
            rows = {row['id']: row for row in data['items']}
            self.assertEqual(list(rows), [11, 12, 13, 14, 16, 18])
            self.assertEqual(rows[11]['kind'], 'sh7')
            self.assertEqual(rows[11]['tags']['railway:signal:stop:caption'], 'NF')
            self.assertEqual(rows[11]['tags']['railway:signal:main'], 'DE-BOStrab:f')
            self.assertEqual(rows[16]['kind'], 'ne5')
            self.assertNotIn('railway:signal:stop:caption', rows[16]['tags'])
            self.assertEqual(rows[12]['tags']['tram'], 'yes')
            self.assertEqual(rows[12]['tags']['ref:IFOPT'], 'de:08212:1001:1:1')
            self.assertEqual(rows[13]['tags']['light_rail'], 'yes')
            self.assertEqual((rows[14]['tags']['tram'], rows[14]['tags']['light_rail']), ('yes', 'yes'))
            self.assertEqual(rows[14]['tracks'], [])
            self.assertEqual(rows[18]['tags']['train'], 'yes')
            self.assertEqual(rows[18]['tags']['description'], 'regional')
            self.assertEqual(rows[18]['tags']['railway:track_ref'], '1')
            track = rows[12]['tracks'][0]
            self.assertEqual(len(rows[12]['tracks']), 1)
            self.assertEqual(track['tags']['tunnel'], 'yes')
            self.assertEqual(track['tags']['oneway'], 'yes')
            self.assertEqual(track['before'], rows[11]['xy'])
            self.assertEqual(track['after'], rows[13]['xy'])
            self.assertTrue(all(isinstance(value, int) for value in rows[12]['xy']))

    def test_conflicting_overlapping_extracts_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            first, second = root / 'first.osm', root / 'second.osm'
            first.write_text(OSM, encoding='utf-8')
            second.write_text(OSM.replace('v="NF"', 'v="2S"'), encoding='utf-8')
            east, north = markers.PROJECT(8.417, 49.009)
            stations = geo.STRtree([geo.Point(east, north)])
            with self.assertRaisesRegex(ValueError, 'Conflicting OSM node 11'):
                markers.collect([first, second], stations)

    def test_check_rejects_unrecognized_marker_kind(self):
        data = {
            'scale': 100,
            'station_radius_m': markers.RADIUS,
            'items': [{'id': 1, 'tags': {}, 'kind': None, 'xy': [0, 0], 'tracks': []}],
        }
        with self.assertRaisesRegex(ValueError, 'Invalid or duplicate stop marker'):
            markers.check(data)


if __name__ == '__main__':
    unittest.main()
