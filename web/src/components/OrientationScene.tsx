import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toThreeQuaternion } from '../lib/orientation'
import type { OrientationMapping } from '../lib/orientation'
import type { Telemetry } from '../types/protocol'

function AxisArrow({ direction, color }: { direction: THREE.Vector3; color: string }) {
  const rotation = useMemo(
    () =>
      new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction),
      ),
    [direction],
  )
  return (
    <group rotation={rotation} position={direction.clone().multiplyScalar(0.48)}>
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 0.72, 8]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <coneGeometry args={[0.055, 0.14, 8]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  )
}

function SensorBoard({
  telemetry,
  mapping,
}: {
  telemetry: Telemetry | null
  mapping: OrientationMapping
}) {
  const board = useRef<THREE.Group>(null)
  const target = useRef(new THREE.Quaternion())

  useEffect(() => {
    if (telemetry !== null && board.current !== null) {
      const { x, y, z, w } = toThreeQuaternion(telemetry.orientation.quaternion, mapping)
      target.current.set(x, y, z, w)
    }
  }, [telemetry, mapping])

  useFrame((_, delta) => {
    if (board.current !== null) {
      board.current.quaternion.slerp(target.current, 1 - Math.exp(-delta * 9))
    }
  })

  return (
    <group ref={board}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[2.25, 0.12, 1.55]} />
        <meshStandardMaterial color="#164b49" roughness={0.62} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.1, 0]} castShadow>
        <boxGeometry args={[0.62, 0.13, 0.58]} />
        <meshStandardMaterial color="#111a24" roughness={0.36} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.18, 0]} castShadow>
        <boxGeometry args={[0.34, 0.08, 0.34]} />
        <meshStandardMaterial color="#a9b5b4" metalness={0.52} roughness={0.3} />
      </mesh>
      {[-0.88, 0.88].flatMap((x) =>
        [-0.48, 0.48].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.09, z]}>
            <cylinderGeometry args={[0.065, 0.065, 0.045, 16]} />
            <meshStandardMaterial color="#d5aa62" metalness={0.72} roughness={0.3} />
          </mesh>
        )),
      )}
      <AxisArrow direction={new THREE.Vector3(1, 0, 0)} color="#ff6b73" />
      <AxisArrow direction={new THREE.Vector3(0, 1, 0)} color="#8ad56f" />
      <AxisArrow direction={new THREE.Vector3(0, 0, 1)} color="#63b3ff" />
    </group>
  )
}

function CameraControls() {
  const { camera, gl } = useThree()
  const controls = useRef<OrbitControls | null>(null)

  useEffect(() => {
    const instance = new OrbitControls(camera, gl.domElement)
    instance.enablePan = false
    instance.enableDamping = true
    instance.minDistance = 3
    instance.maxDistance = 9
    controls.current = instance
    return () => {
      instance.dispose()
      controls.current = null
    }
  }, [camera, gl])

  useFrame(() => controls.current?.update())
  return null
}

export function OrientationScene({
  telemetry,
  mapping = 'sensor',
}: {
  telemetry: Telemetry | null
  mapping?: OrientationMapping
}) {
  return (
    <div className="orientation-scene" role="img" aria-label="Three-dimensional sensor orientation view">
      <Canvas camera={{ position: [3.8, 3.2, 4.1], fov: 40 }} dpr={[1, 1.5]}>
        <color attach="background" args={['#101923']} />
        <ambientLight intensity={1.4} />
        <directionalLight position={[4, 6, 3]} intensity={2.2} castShadow />
        <gridHelper args={[8, 16, '#43515d', '#26333e']} position={[0, -1.1, 0]} />
        <axesHelper args={[1.45]} />
        <SensorBoard telemetry={telemetry} mapping={mapping} />
        <CameraControls />
      </Canvas>
    </div>
  )
}
