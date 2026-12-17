<?php
// Genera los iconos PWA de ENLÁZATE desde frontend/public/brand-symbol.png.
// Uso: php tools/gen-icons.php
declare(strict_types=1);

$root = dirname(__DIR__);
$srcPath = $root . '/frontend/public/brand-symbol.png';
$outDir = $root . '/frontend/public';

$src = imagecreatefrompng($srcPath);
if ($src === false) {
    fwrite(STDERR, "No se pudo leer $srcPath\n");
    exit(1);
}
imagesavealpha($src, true);

function make_icon($src, string $path, int $size, float $logoWidthRatio): void
{
    $sw = imagesx($src);
    $sh = imagesy($src);

    $dst = imagecreatetruecolor($size, $size);
    $white = imagecolorallocate($dst, 255, 255, 255);
    imagefilledrectangle($dst, 0, 0, $size, $size, $white);
    imagealphablending($dst, true);

    $targetW = (int) round($size * $logoWidthRatio);
    $targetH = (int) round($targetW * $sh / $sw);
    if ($targetH > $targetW) {
        $targetH = (int) round($size * $logoWidthRatio);
        $targetW = (int) round($targetH * $sw / $sh);
    }
    $x = (int) round(($size - $targetW) / 2);
    $y = (int) round(($size - $targetH) / 2);

    imagecopyresampled($dst, $src, $x, $y, 0, 0, $targetW, $targetH, $sw, $sh);
    imagepng($dst, $path, 9);
    imagedestroy($dst);

    echo basename($path) . " {$size}x{$size}\n";
}

// Iconos normales: logo al 66 % del ancho, centrado, fondo blanco.
make_icon($src, $outDir . '/icon-192.png', 192, 0.66);
make_icon($src, $outDir . '/icon-512.png', 512, 0.66);
// Maskable: logo al 52 % para quedar dentro de la zona segura.
make_icon($src, $outDir . '/icon-maskable-512.png', 512, 0.52);
// Apple touch icon: 180 px, sin transparencia.
make_icon($src, $outDir . '/apple-touch-icon.png', 180, 0.66);

imagedestroy($src);
