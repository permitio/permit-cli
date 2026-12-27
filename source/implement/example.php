<?php

// Save this as example.php, and start it with:
//   php -S 127.0.0.1:4000 example.php

declare(strict_types=1);

use Permit\Exception\PermitException;
use Permit\Permit;

require __DIR__ . '/vendor/autoload.php';

// Nobody gets access before there is a decision.
http_response_code(500);
header('Content-Type: application/json');

// The client reads the API key from PERMIT_API_KEY.
$permit = new Permit(pdpUrl: 'http://localhost:7766');

try {
    if ($permit->check('{{USER_ID}}', '{{ACTIONS}}', '{{RESOURCES}}')) {
        http_response_code(200);
        $result = '{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!';
    } else {
        http_response_code(403);
        $result = '{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!';
    }
} catch (PermitException $e) {
    error_log($e->getMessage());
    $result = 'The permission check failed.';
}

echo json_encode(['result' => $result], JSON_THROW_ON_ERROR);
