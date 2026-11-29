const fs = require('fs');
const path = require('path');

const logoUri = fs.readFileSync(path.join(__dirname, 'spotplay_logo_datauri.txt'), 'utf8').trim();
const mockPath = path.join(__dirname, '../src/data/mockVideos.js');
let content = fs.readFileSync(mockPath, 'utf8');

// Replace CURRENT_USER name, username and avatar
content = content.replace(
  /"name":\s*"Leonardo",\s*"username":\s*"Leonardo",\s*"avatar":\s*"[^"]+"/,
  `"name": "Spot play",\n  "username": "spot play",\n  "avatar": "${logoUri}"`
);

// Replace bio if needed
content = content.replace(
  /"bio":\s*"[^"]*Leonardo[^"]*"/,
  `"bio": "Cuenta oficial de Spot Play ✨🎥 Videos cortos, directos y mi Vitrina comercial."`
);

// In INITIAL_VIDEOS, update author Leonardo to Spot play with logo
content = content.replace(
  /"author":\s*\{\s*"id":\s*"user-1794726360816",\s*"name":\s*"Leonardo",\s*"username":\s*"Leonardo",\s*"avatar":\s*"[^"]+"/g,
  `"author": {\n      "id": "user-1794726360816",\n      "name": "Spot play",\n      "username": "spot play",\n      "avatar": "${logoUri}"`
);

fs.writeFileSync(mockPath, content, 'utf8');
console.log('Successfully updated mockVideos.js with Spot Play logo and @spot play!');
