import { readFileSync } from 'node:fs'
import { BoxGeometry, Mesh, MeshBasicMaterial, PointLight, Scene, ShaderChunk, type WebGLRenderer } from 'three'
import { expect, test } from 'vitest'
import { GRID, LAMPS, SOURCES } from '../src/three/lamps'
import '../src/three/shade'
import { Shadows } from '../src/three/shadows'

test('bounced light is there for every lamp and source, and fits its grid', () => {
  const file = readFileSync('public/gfx/light.bin'), long = file.readUInt32LE(0), list = JSON.parse(file.subarray(4, 4 + long).toString()) as { from: number[]; size: number[]; top: number }[]
  expect(list).toHaveLength(LAMPS.length + SOURCES.length)
  let bytes = 4 + long
  for (const { from, size, top } of list) {
    expect(top).toBeGreaterThan(0)
    for (const i of [0, 1, 2]) expect(from[i] + size[i]).toBeLessThanOrEqual(GRID.count[i])
    bytes += size[0] * size[1] * size[2] * 12
  }
  expect(file.length).toBe(bytes)
})

test('the changes to the lighting of three are in place', () => {
  const chunks = ShaderChunk as unknown as Record<string, string>
  expect(chunks.shadowmap_pars_fragment).toContain('MEET( way )')
  expect(chunks.lights_fragment_maps).toContain('NUM_LIGHT_PROBE_GRIDS == 0')
  expect(chunks.tonemapping_pars_fragment).toContain('AgXToneMapping( max( color')
})

test('things that rest go into the kept shadows, and leave them when they move', () => {
  const scene = new Scene(), box = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), late = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), light = new PointLight(), shadows = new Shadows()
  const none = () => {}, renderer = { autoClear: true, getRenderTarget: () => null, setRenderTarget: none, clear: none, render: none, getContext: () => ({ blitFramebuffer: none }), state: { bindFramebuffer: none }, properties: { get: () => ({ __webglFramebuffer: {} }) } } as unknown as WebGLRenderer
  const frame = (dt: number) => { scene.updateMatrixWorld(); shadows.update(renderer, scene, dt); return [...shadows.moving()] }
  box.castShadow = late.castShadow = true
  scene.add(box)
  shadows.give(light, 16)
  shadows.place(light, true)
  expect(frame(0.1)).toEqual([])
  box.position.x = 1
  expect(frame(0.1)).toEqual([box])
  expect(frame(0.5)).toEqual([box])
  expect(frame(0.5)).toEqual([])
  scene.add(late)
  expect(frame(0.1)).toEqual([late])
  late.visible = false
  expect(frame(0.1)).toEqual([])
})
