<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

$baseDir = __DIR__;
$dataDir = $baseDir . DIRECTORY_SEPARATOR . 'data';
$uploadsDir = $baseDir . DIRECTORY_SEPARATOR . 'uploads';

if (!is_dir($dataDir)) {
    @mkdir($dataDir, 0775, true);
}
if (!is_dir($uploadsDir)) {
    @mkdir($uploadsDir, 0775, true);
}

$configFile = $dataDir . DIRECTORY_SEPARATOR . 'config.json';
$wishesFile = $dataDir . DIRECTORY_SEPARATOR . 'wishes.json';
$guestsFile = $dataDir . DIRECTORY_SEPARATOR . 'guests.json';

function jsonResponse(array $payload, int $code = 200): void {
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    exit;
}

function readJsonFile(string $path): mixed {
    if (!is_file($path)) {
        return null;
    }
    $raw = @file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return json_last_error() === JSON_ERROR_NONE ? $decoded : null;
}

function writeJsonFile(string $path, mixed $data): bool {
    $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($encoded === false) {
        return false;
    }
    return @file_put_contents($path, $encoded, LOCK_EX) !== false;
}

function clearSavedAudioFiles(string $uploadsDir): void {
    $matches = glob($uploadsDir . DIRECTORY_SEPARATOR . 'custom-backsound.*');
    if (is_array($matches)) {
        foreach ($matches as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
    }
}

$action = $_GET['action'] ?? 'load';

if ($action === 'load') {
    jsonResponse([
        'ok' => true,
        'serverMode' => true,
        'config' => readJsonFile($configFile),
        'wishes' => readJsonFile($wishesFile),
        'guests' => readJsonFile($guestsFile)
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['ok' => false, 'error' => 'Method not allowed'], 405);
}

if ($action === 'upload_audio') {
    if (!isset($_FILES['audio']) || $_FILES['audio']['error'] !== UPLOAD_ERR_OK) {
        jsonResponse(['ok' => false, 'error' => 'Upload audio gagal'], 400);
    }

    $origName = (string)($_FILES['audio']['name'] ?? 'backsound.mp3');
    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    $allowedExt = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm'];
    if (!in_array($ext, $allowedExt, true)) {
        jsonResponse(['ok' => false, 'error' => 'Format audio tidak didukung'], 400);
    }

    clearSavedAudioFiles($uploadsDir);
    $destFilename = 'custom-backsound.' . $ext;
    $destPath = $uploadsDir . DIRECTORY_SEPARATOR . $destFilename;

    if (!@move_uploaded_file($_FILES['audio']['tmp_name'], $destPath)) {
        jsonResponse(['ok' => false, 'error' => 'Gagal menyimpan file audio ke server'], 500);
    }

    $title = preg_replace('/\.[^.]+$/', '', basename($origName));
    jsonResponse([
        'ok' => true,
        'url' => './uploads/' . $destFilename,
        'title' => $title ?: 'Audio Custom'
    ]);
}

if ($action === 'clear_audio') {
    clearSavedAudioFiles($uploadsDir);
    jsonResponse(['ok' => true]);
}

if ($action === 'reset_all') {
    if (is_file($configFile)) {
        @unlink($configFile);
    }
    clearSavedAudioFiles($uploadsDir);
    jsonResponse(['ok' => true]);
}

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody ?: '', true);
if (json_last_error() !== JSON_ERROR_NONE || !is_array($body)) {
    jsonResponse(['ok' => false, 'error' => 'Payload JSON tidak valid'], 400);
}

if ($action === 'save_config') {
    if (!writeJsonFile($configFile, $body)) {
        jsonResponse(['ok' => false, 'error' => 'Gagal menulis data/config.json'], 500);
    }
    jsonResponse(['ok' => true]);
}

if ($action === 'save_wishes') {
    if (!writeJsonFile($wishesFile, $body)) {
        jsonResponse(['ok' => false, 'error' => 'Gagal menulis data/wishes.json'], 500);
    }
    jsonResponse(['ok' => true]);
}

if ($action === 'save_guests') {
    if (!writeJsonFile($guestsFile, $body)) {
        jsonResponse(['ok' => false, 'error' => 'Gagal menulis data/guests.json'], 500);
    }
    jsonResponse(['ok' => true]);
}

jsonResponse(['ok' => false, 'error' => 'Unknown action'], 400);
