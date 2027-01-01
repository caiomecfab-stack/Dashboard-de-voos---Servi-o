#!/usr/bin/env python3
"""Gera as falas do jogo em audio/*.mp3 (e o pacote audios.json, que o jogo carrega) com o modelo Kokoro (Apache 2.0), sem internet na hora de jogar.

Uso:  pip install kokoro-onnx soundfile      (e ter o ffmpeg instalado)
      python gerar_audios.py PASTA_DOS_MODELOS
Modelos: kokoro-v1.0.onnx e voices-v1.0.bin, da release "model-files-v1.0" de thewh1teagle/kokoro-onnx.
Para trocar uma fala por voz humana, grave um mp3 com o mesmo nome em audio/ e rode:
      python gerar_audios.py --empacotar
"""
import base64, glob, json, os, subprocess, sys, tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))

PT = {
    'pt_ola': 'Oi, Levi! Eu sou o Bip. Escolha uma ilha e vamos brincar!',
    'pt_letras': 'Pegue as letras na ordem para formar a palavra.',
    'pt_numeros': 'Pule pelas pedras até o número que eu falar.',
    'pt_animais': 'Escute em inglês e ande até o animal certo.',
    'pt_fale': 'Agora é a sua vez de falar em inglês.',
    'pt_ouviu': 'Boa tentativa! Escute mais uma vez.',
    'pt_quase': 'Quase! Tente outra vez.',
    'pt_descanso': 'Levi, que tal descansar os olhos e beber um pouco de água?',
    'pt_elogio1': 'Você conseguiu, Levi!',
    'pt_elogio2': 'Muito bem! Você se esforçou!',
    'pt_elogio3': 'Que legal! Você não desistiu.',
    'pt_elogio4': 'Mandou bem, explorador!',
    'pt_w_bola': 'Bo, la. Bola!', 'pt_w_gato': 'Ga, to. Gato!', 'pt_w_sapo': 'Sa, po. Sapo!',
    'pt_w_pato': 'Pa, to. Pato!', 'pt_w_casa': 'Ca, sa. Casa!',
    'pt_a_cachorro': 'Cachorro!', 'pt_a_peixe': 'Peixe!',
    'pt_l_a': 'A.', 'pt_l_b': 'Bê.', 'pt_l_c': 'Cê.', 'pt_l_g': 'Gê.', 'pt_l_l': 'Éle.',
    'pt_l_o': 'Ó.', 'pt_l_p': 'Pê.', 'pt_l_s': 'Ésse.', 'pt_l_t': 'Tê.',
}
for i, n in enumerate('um dois três quatro cinco seis sete oito nove dez'.split(), 1):
    PT[f'pt_n{i}'] = n.capitalize() + '!'

EN = {
    'en_ball': 'Ball.', 'en_cat': 'Cat.', 'en_frog': 'Frog.', 'en_duck': 'Duck.', 'en_house': 'House.',
    'en_dog': 'Dog.', 'en_fish': 'Fish.',
    'en_great': 'Great job!', 'en_awesome': 'Awesome!', 'en_didit': 'You did it!', 'en_again': 'Good try! Listen.',
}
for w in ['cat', 'dog', 'frog', 'duck', 'fish']:
    EN[f'en_find_{w}'] = f'Find the {w}!'
for w in ['ball', 'cat', 'frog', 'duck', 'house', 'dog', 'fish']:
    EN[f'en_say_{w}'] = f'Say: {w}.'
for i, n in enumerate('one two three four five six seven eight nine ten'.split(), 1):
    EN[f'en_n{i}'] = n.capitalize() + '!'
    EN[f'en_jump{i}'] = f'Jump to number {n}!'
    EN[f'en_say_n{i}'] = f'Say: {n}.'

def empacota():
    pacote = {os.path.basename(f)[:-4]: base64.b64encode(open(f, 'rb').read()).decode()
              for f in sorted(glob.glob(os.path.join(AQUI, 'audio', '*.mp3')))}
    with open(os.path.join(AQUI, 'audios.json'), 'w') as saida:
        json.dump(pacote, saida, separators=(',', ':'))
    print(len(pacote), 'falas empacotadas')

def gera(models):
    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(models, 'kokoro-v1.0.onnx'), os.path.join(models, 'voices-v1.0.bin'))
    out = os.path.join(AQUI, 'audio')
    os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for items, voice, lang, speed in ((PT, 'pf_dora', 'pt-br', 0.92), (EN, 'af_heart', 'en-us', 0.85)):
            for key, text in items.items():
                samples, rate = k.create(text, voice=voice, speed=speed, lang=lang)
                wav = os.path.join(tmp, key + '.wav')
                sf.write(wav, samples, rate)
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '48k',
                                os.path.join(out, key + '.mp3')], check=True)
    print(len(PT) + len(EN), 'falas geradas')

if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else '.'
    if arg != '--empacotar':
        gera(arg)
    empacota()
