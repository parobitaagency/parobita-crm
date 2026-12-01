#!/bin/bash
# Burak'ın Mac'inde çalıştırılır: ~/Downloads/parobita-imza içindeki imzasız dosyaları imzalar
cd "$(dirname "$0")"
D=~/Downloads
for p in burak korhan; do
  mkdir -p "$D/ara-$p"
  shortcuts sign -m anyone -i ara_$p.shortcut -o "$D/ara-$p/Parobita Ara.shortcut"
  shortcuts sign -m anyone -i senkron_$p.shortcut -o "$D/ara-$p/Parobita Senkron.shortcut"
  [ -f sesli_$p.shortcut ] && shortcuts sign -m anyone -i sesli_$p.shortcut -o "$D/ara-$p/Parobita Sesli.shortcut"
  [ -f sesli_oto_$p.shortcut ] && shortcuts sign -m anyone -i sesli_oto_$p.shortcut -o "$D/ara-$p/Parobita Sesli Oto.shortcut"
done
[ -f donus_test.shortcut ] && shortcuts sign -m anyone -i donus_test.shortcut -o "$D/ara-burak/Parobita Donus Testi.shortcut"
[ -f sesli_test.shortcut ] && shortcuts sign -m anyone -i sesli_test.shortcut -o "$D/ara-burak/Parobita Ses Testi.shortcut"
echo; echo "Tamam. ~/Downloads/ara-burak ve ara-korhan güncellendi."
open "$D/ara-burak"
