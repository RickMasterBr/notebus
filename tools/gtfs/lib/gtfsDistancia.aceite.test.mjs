// Aceite do v1-e2-25: o leitor do GTFS devolve a distância (`shape_dist_traveled`, em metros) de cada horário.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { lerFeed } from './gtfs.mjs';

const BASE = {
  'routes.txt': 'route_id,route_short_name\nR1,1\n',
  'trips.txt': 'route_id,service_id,trip_id,direction_id\nR1,U1,T1,0\n',
  'stops.txt': 'stop_id,stop_code,stop_lat,stop_lon\nP1,100,39.7436,-8.8071\nP2,101,39.7500,-8.8100\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nU1,1,1,1,1,1,0,0,20260101,20261231\n',
};
const feed = (stopTimes) => {
  const pasta = mkdtempSync(path.join(tmpdir(), 'notebus-gtfs-dist-'));
  for (const [nome, texto] of Object.entries({ ...BASE, 'stop_times.txt': stopTimes })) writeFileSync(path.join(pasta, nome), texto);
  return pasta;
};

test('distancia vem de shape_dist_traveled como numero', () => {
  const f = lerFeed(feed(
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence,shape_dist_traveled,timepoint\n' +
    'T1,08:00:00,08:00:00,P1,1,0.00,1\nT1,08:05:00,08:05:00,P2,2,670.55,1\n',
  ));
  assert.deepEqual(f.horarios.map((h) => h.distancia), [0, 670.55]);
});

test('distancia vazia ou coluna ausente vale null', () => {
  const vazia = lerFeed(feed(
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence,shape_dist_traveled\nT1,08:00:00,08:00:00,P1,1,\n',
  ));
  assert.equal(vazia.horarios[0].distancia, null);
  const ausente = lerFeed(feed('trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,08:00:00,08:00:00,P1,1\n'));
  assert.equal(ausente.horarios[0].distancia, null);
});
