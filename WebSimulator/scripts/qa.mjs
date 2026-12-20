import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectDir = path.resolve(webDir, '..');
const modelPath = path.join(webDir, 'public/models/Lamborghini_Aventador.glb');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(modelPath);
const nodeNames = doc.getRoot().listNodes().map(node => node.getName());
const animations = doc.getRoot().listAnimations().map(animation => animation.getName());
for (const required of ['BODY_SHELL', 'Chassis_Carbon_Tub', 'Engine_Block', 'Door_L_Pivot', 'Door_R_Pivot', 'Hood_Pivot', 'Engine_Cover_Pivot', 'Steer_FL', 'Wheel_FL_Spin', 'Steering_Wheel_Pivot']) {
  assert(nodeNames.includes(required), `GLB is missing required named node: ${required}`);
}
for (const required of ['Door_Left_Open', 'Door_Right_Open', 'Hood_Open', 'Engine_Cover_Open', 'Wheel_FL_Revolution']) {
  assert(animations.includes(required), `GLB is missing animation: ${required}`);
}
console.log(`GLB check: ${nodeNames.length} nodes, ${animations.length} animation clips`);

const vite = await createServer({ server: { host: '127.0.0.1', port: 5174, strictPort: true } });
await vite.listen();
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
page.on('requestfailed', request => {
  if (!request.url().includes('favicon')) errors.push(`Request failed: ${request.url()} ${request.failure()?.errorText ?? ''}`);
});
try {
  await page.goto('http://127.0.0.1:5174/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__AVENTADOR_MODEL__), undefined, { timeout: 60000 });
  const browserNodes = await page.evaluate(() => {
    const names = new Set();
    window.__AVENTADOR_MODEL__?.traverse(object => names.add(object.name));
    return [...names];
  });
  for (const required of ['Door_L_Pivot', 'Door_R_Pivot', 'Hood_Pivot', 'Engine_Cover_Pivot', 'Steer_FL', 'Wheel_FL_Spin', 'Steering_Wheel_Pivot']) {
    assert(browserNodes.includes(required), `Loaded browser model is missing ${required}`);
  }
  await page.screenshot({ path: path.join(projectDir, 'Renders/showroom-preview.png') });
  console.log('Browser check: GLB loaded into the Three.js showroom');

  const rotation = (name, axis) => page.evaluate(([nodeName, component]) => {
    return window.__AVENTADOR_MODEL__?.getObjectByName(nodeName)?.rotation[component] ?? Number.NaN;
  }, [name, axis]);
  const emission = materialName => page.evaluate(name => {
    let result = Number.NaN;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (material.name === name && 'emissiveIntensity' in material) result = material.emissiveIntensity;
      }
    });
    return result;
  }, materialName);
  const position = () => page.evaluate(() => window.__AVENTADOR_MODEL__?.parent?.position.toArray() ?? []);

  await page.getByRole('tab', { name: 'Doors' }).click();
  await page.getByRole('button', { name: 'Open both' }).click();
  await page.waitForFunction(() => {
    const model = window.__AVENTADOR_MODEL__;
    return (model?.getObjectByName('Door_L_Pivot')?.rotation.z ?? 0) < -.9 && (model?.getObjectByName('Door_R_Pivot')?.rotation.z ?? 0) > .9;
  });
  assert((await rotation('Door_L_Pivot', 'z')) < -.9 && (await rotation('Door_R_Pivot', 'z')) > .9, 'Both scissor door pivots should open');
  await page.getByRole('button', { name: 'Close both' }).click();
  await page.waitForFunction(() => Math.abs(window.__AVENTADOR_MODEL__?.getObjectByName('Door_L_Pivot')?.rotation.z ?? 1) < .08);
  await page.getByRole('button', { name: 'Left door' }).click();
  await page.waitForFunction(() => (window.__AVENTADOR_MODEL__?.getObjectByName('Door_L_Pivot')?.rotation.z ?? 0) < -.75);
  assert(Math.abs(await rotation('Door_R_Pivot', 'z')) < .08, 'Left door control should leave the right door closed');
  await page.getByRole('button', { name: 'Right door' }).click();
  await page.waitForFunction(() => (window.__AVENTADOR_MODEL__?.getObjectByName('Door_R_Pivot')?.rotation.z ?? 0) > .75);
  await page.getByRole('button', { name: 'Left door' }).click();
  await page.getByRole('button', { name: 'Right door' }).click();

  await page.getByRole('button', { name: 'Open hood' }).click();
  await page.waitForFunction(() => (window.__AVENTADOR_MODEL__?.getObjectByName('Hood_Pivot')?.rotation.x ?? 0) < -.45);
  assert((await rotation('Hood_Pivot', 'x')) < -.45, 'Front hood hinge should rotate open');
  await page.getByRole('button', { name: 'Show engine details' }).click();
  await page.waitForFunction(() => (window.__AVENTADOR_MODEL__?.getObjectByName('Engine_Cover_Pivot')?.rotation.x ?? 0) > .55);
  assert((await rotation('Engine_Cover_Pivot', 'x')) > .55, 'Engine cover hinge should rotate open');
  await page.getByRole('button', { name: 'Close hood' }).click();
  await page.getByRole('button', { name: 'Close engine cover' }).click();
  console.log('Interaction check: scissor doors, front hood and V12 cover animate on their pivots');

  await page.getByRole('tab', { name: 'Lights' }).click();
  assert((await emission('Headlight_Emission')) > 1, 'Headlights should start illuminated');
  await page.getByRole('button', { name: 'Front headlights' }).click();
  await page.waitForFunction(() => {
    let intensity = Number.NaN;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Headlight_Emission' && 'emissiveIntensity' in material) intensity = material.emissiveIntensity;
    });
    return intensity < .2;
  });
  await page.getByRole('button', { name: 'Front headlights' }).click();
  await page.getByRole('button', { name: 'High beam' }).click();
  await page.waitForFunction(() => {
    let intensity = 0;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Headlight_Emission' && 'emissiveIntensity' in material) intensity = material.emissiveIntensity;
    });
    return intensity > 4;
  });
  await page.getByRole('button', { name: 'Rear lights' }).click();
  await page.waitForFunction(() => {
    let intensity = Number.NaN;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Taillight_Emission' && 'emissiveIntensity' in material) intensity = material.emissiveIntensity;
    });
    return intensity < .2;
  });
  await page.getByRole('button', { name: 'Rear lights' }).click();
  await page.getByRole('button', { name: 'Hazard lights' }).click();
  await page.waitForFunction(() => {
    let intensity = 0;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Indicator_Left_Emission' && 'emissiveIntensity' in material) intensity = material.emissiveIntensity;
    });
    return intensity > 1;
  });
  assert((await emission('Indicator_Right_Emission')) > 1, 'Hazard lights should pulse on both corners');
  await page.getByRole('button', { name: 'Hazard lights' }).click();
  await page.getByRole('button', { name: 'Auto indicators' }).click();
  console.log('Interaction check: headlamps, high beam and hazard indicators update GLB materials');

  await page.getByRole('tab', { name: 'Design' }).click();
  await page.getByLabel('Body paint color').fill('#14b86c');
  await page.waitForFunction(() => {
    let color = '';
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Body_Paint') color = `#${material.color.getHexString()}`;
    });
    return color.toLowerCase() === '#14b86c';
  });
  await page.getByRole('button', { name: 'Arancio Atlas' }).click();
  await page.getByLabel('Wheel color').fill('#bcc5cf');
  await page.locator('select[aria-label="Rim finish"]').selectOption('brushed');
  await page.waitForFunction(() => {
    let roughness = Number.NaN;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Rim_Alloy') roughness = material.roughness;
    });
    return Math.abs(roughness - .39) < .01;
  });
  console.log('Interaction check: paint configurator applies color to the loaded vehicle material');

  await page.getByRole('tab', { name: 'Drive' }).click();
  await page.locator('.panel-footer button').click();
  assert((await page.locator('.render-quality').innerText()) === 'PERFORMANCE MODE', 'Render quality control should enable performance mode');
  await page.getByRole('button', { name: 'Start engine', exact: true }).click();
  await page.locator('.panel-content').getByRole('button', { name: 'Enter test drive' }).click();
  await page.waitForFunction(() => document.querySelector('.app-shell')?.getAttribute('data-driving') === 'true');
  const start = await position();
  const accelerator = page.getByRole('button', { name: 'Accelerate' });
  await accelerator.hover(); await page.mouse.down(); await page.waitForTimeout(1800); await page.mouse.up();
  await page.waitForFunction(() => Number(document.querySelector('.drive-readout b')?.textContent ?? 0) > 0, undefined, { timeout: 12000 });
  const afterAcceleration = await position();
  assert(afterAcceleration.length === 3 && Math.hypot(afterAcceleration[0] - start[0], afterAcceleration[2] - start[2]) > .35, 'Accelerator should move the car through the track');
  await page.screenshot({ path: path.join(projectDir, 'Renders/test-track-preview.png') });
  const wheelBefore = await rotation('Wheel_FL_Spin', 'x');
  const left = page.getByRole('button', { name: 'Steer left' });
  await left.hover(); await page.mouse.down();
  await page.waitForFunction(() => Math.abs(window.__AVENTADOR_MODEL__?.getObjectByName('Steer_FL')?.rotation.y ?? 0) > .35);
  await page.waitForFunction(() => {
    let intensity = 0;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Indicator_Left_Emission' && 'emissiveIntensity' in material) intensity = material.emissiveIntensity;
    });
    return intensity > 1;
  }, undefined, { timeout: 2500 });
  assert(Math.abs(await rotation('Steering_Wheel_Pivot', 'z')) > 1, 'Steering wheel should follow front wheel input');
  await page.mouse.up();
  await page.waitForTimeout(700);
  assert(Math.abs(await rotation('Wheel_FL_Spin', 'x') - wheelBefore) > .4, 'Wheel should rotate with driven distance');
  const brake = page.getByRole('button', { name: 'Brake', exact: true });
  await brake.hover(); await page.mouse.down();
  await page.waitForFunction(() => {
    let intensity = 0;
    window.__AVENTADOR_MODEL__?.traverse(object => {
      const mesh = object;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material.name === 'Taillight_Emission' && 'emissiveIntensity' in material) intensity = material.emissiveIntensity;
    });
    return intensity > 3.8;
  });
  await page.mouse.up();
  const reverse = page.getByRole('button', { name: 'Reverse' });
  await reverse.hover(); await page.mouse.down(); await page.waitForTimeout(1450); await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('.drive-readout strong')?.textContent === 'R', undefined, { timeout: 10000 });
  await page.getByRole('button', { name: 'Reset position' }).click();
  await page.waitForFunction(() => {
    const p = window.__AVENTADOR_MODEL__?.parent?.position;
    return Boolean(p && Math.abs(p.x) < .03 && Math.abs(p.z) < .03);
  });
  const keyboardStart = await position();
  await page.keyboard.down('w'); await page.waitForTimeout(900); await page.keyboard.up('w');
  await page.waitForFunction(() => Number(document.querySelector('.drive-readout b')?.textContent ?? 0) > 0, undefined, { timeout: 12000 });
  const keyboardEnd = await position();
  assert(Math.hypot(keyboardEnd[0] - keyboardStart[0], keyboardEnd[2] - keyboardStart[2]) > .15, 'W keyboard control should move the car');
  await page.getByRole('button', { name: 'Reset position' }).click();
  console.log('Interaction check: pointer controls, keyboard throttle, steering, wheel rotation, braking, reverse and reset work');

  await page.locator('.mode-switch button').first().click();
  await page.waitForFunction(() => document.querySelector('.app-shell')?.getAttribute('data-driving') === 'false');
  await page.getByRole('tab', { name: 'Camera' }).click();
  for (const preset of ['Front', 'Rear', 'Side', 'Cockpit', 'Top', 'Orbit', 'Free']) {
    await page.locator('.camera-dock button').filter({ hasText: preset }).click();
    assert(await page.locator('.camera-dock button.active').filter({ hasText: preset }).count() === 1, `${preset} camera preset should become active`);
  }

  await page.getByRole('button', { name: 'Import a GLB model' }).click();
  await page.locator('input[type=file]').setInputFiles(modelPath);
  await page.waitForFunction(() => Boolean(window.__AVENTADOR_MODEL__?.getObjectByName('Door_L_Pivot')), undefined, { timeout: 60000 });
  assert((await page.locator('.vehicle-caption').innerText()).includes('AVENTADOR'), 'Uploaded GLB should replace the current asset');
  console.log('Interaction check: local GLB import reloads the vehicle into the scene');

  await page.getByRole('tab', { name: 'Design' }).click();
  await page.locator('.panel-footer button').click();
  assert((await page.locator('.render-quality').innerText()) === 'STUDIO QUALITY', 'Render quality control should restore studio quality');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const mobilePanel = await page.locator('.control-panel').boundingBox();
  assert(mobilePanel && mobilePanel.x >= 0 && mobilePanel.x + mobilePanel.width <= 390, 'Mobile control panel should fit the viewport');
  assert(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth), 'Mobile layout should not overflow horizontally');
  await page.screenshot({ path: path.join(projectDir, 'Renders/mobile-preview.png') });
  console.log('Responsive check: controls fit a 390 px mobile viewport');

  assert(errors.length === 0, `Browser errors were logged:\n${errors.join('\n')}`);
  console.log('Browser console: no uncaught exceptions or failed resource requests');
  console.log('Screenshots written to D:\\Lamborghini_Aventador_3D\\Renders');
} finally {
  await browser.close();
  await vite.close();
}
