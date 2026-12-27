const express = require('express');
const { Permit } = require('permitio');

const permit = new Permit({
  pdp: 'http://localhost:7766',
  token: process.env.PERMIT_API_KEY,
});

const app = express();

app.get('/', async (req, res) => {
  let permitted;
  try {
    permitted = await permit.check('{{USER_ID}}', '{{ACTIONS}}', '{{RESOURCES}}');
  } catch (error) {
    // There is no decision, so nobody gets access.
    console.error(error.message);
    res.status(500).json({ result: 'The permission check failed.' });
    return;
  }

  if (permitted) {
    res.status(200).json({
      result: '{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!',
    });
  } else {
    res.status(403).json({
      result: '{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!',
    });
  }
});

app.listen(4000, '127.0.0.1', () => {
  console.log('Listening on http://localhost:4000');
});
