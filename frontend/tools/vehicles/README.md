# 3D vehicles

`auto.js`, `car.js`, `moto.js` and `rider.js` are 3D models written in code. They are rendered to
pictures once, so the website itself never loads a 3D library and stays light on old laptops.

To change a vehicle and make new pictures (needs Python with Pillow and NumPy for the last steps):

1. In this folder: `npm init -y`, `npm i three@0.188.0`, then `node server.cjs`
2. Open `http://localhost:4477/index.html?m=auto,car,moto,rider&shoot` and wait until the tab's title says "saved"
3. `python pack.py`

For the pictures you can turn around in the showroom (`src/components/Spin.jsx`), 36 views, 10° apart:

1. Open `http://localhost:4477/index.html?m=auto,car,moto&spin` and wait for "saved"
2. `python spin.py auto car moto`
