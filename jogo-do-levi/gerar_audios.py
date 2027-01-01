#!/usr/bin/env python3
"""Gera as falas do jogo em audio/*.mp3 (e o pacote audios.json, que o jogo carrega) com o modelo Kokoro (Apache 2.0).

Uso:  pip install kokoro-onnx soundfile      (e ter o ffmpeg instalado)
      python gerar_audios.py PASTA_DOS_MODELOS
Modelos: kokoro-v1.0.onnx e voices-v1.0.bin, da release "model-files-v1.0" de thewh1teagle/kokoro-onnx.
Para trocar uma fala por voz humana, grave um mp3 com o mesmo nome em audio/ e rode:
      python gerar_audios.py --empacotar
A lista de palavras precisa ser a mesma de base.js.
"""
import base64, glob, json, os, subprocess, sys, tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))

# palavra em português, sílabas faladas, palavra em inglês
PALAVRAS = [
    ('bola', 'Bo, la.', 'ball'), ('gato', 'Ga, to.', 'cat'), ('sapo', 'Sa, po.', 'frog'), ('pato', 'Pa, to.', 'duck'),
    ('casa', 'Ca, sa.', 'house'), ('bolo', 'Bo, lo.', 'cake'), ('lobo', 'Lo, bo.', 'wolf'), ('dado', 'Da, do.', 'dice'),
    ('lua', 'Lu, a.', 'moon'), ('ovo', 'O, vo.', 'egg'), ('uva', 'U, va.', 'grape'), ('sol', 'Sol.', 'sun'),
    ('vaca', 'Va, ca.', 'cow'), ('carro', 'Car, ro.', 'car'), ('porco', 'Por, co.', 'pig'), ('cavalo', 'Ca, va, lo.', 'horse'),
    ('banana', 'Ba, na, na.', 'banana'), ('livro', 'Li, vro.', 'book'), ('peixe', 'Pei, xe.', 'fish'),
    ('cachorro', 'Ca, chor, ro.', 'dog'),
]
PT_UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze',
         'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
PT_DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
EN_UN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
         'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
EN_DEZ = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']


def extenso(n, un, dez, liga, cem):
    if n == 100:
        return cem
    if n < 20:
        return un[n]
    return dez[n // 10] + (liga + un[n % 10] if n % 10 else '')


LETRAS = {'a': 'A.', 'b': 'Bê.', 'c': 'Cê.', 'd': 'Dê.', 'e': 'É.', 'g': 'Gê.', 'h': 'Agá.', 'i': 'I.', 'l': 'Éle.',
          'n': 'Êne.', 'o': 'Ó.', 'p': 'Pê.', 'r': 'Érre.', 's': 'Ésse.', 't': 'Tê.', 'u': 'U.', 'v': 'Vê.', 'x': 'Xis.'}

PT = {
    'pt_ola': 'Oi, Levi! Eu sou o Bip. O que vamos aprender hoje?',
    'pt_m_portugues': 'Português! Escolha um jogo e uma fase.',
    'pt_m_matematica': 'Matemática! Escolha um jogo e uma fase.',
    'pt_m_ingles': 'Inglês! Escolha um jogo e uma fase.',
    'pt_i_corridaLetras': 'Dirija o carro e pegue as letras, na ordem.',
    'pt_i_corridaLeitura': 'Leia as placas. Passe o carro na palavra certa.',
    'pt_i_minaLetras': 'Toque nos blocos para juntar as letras, na ordem.',
    'pt_i_trilha': 'Ande pelas pedras até o número certo, e pare em cima dele.',
    'pt_i_corridaNumeros': 'Grande prêmio! Faça a conta e passe na resposta certa. Segure o turbo para correr mais.',
    'pt_i_minaContar': 'Faça a conta e quebre o bloco com a resposta.',
    'pt_i_bichos': 'Escute em inglês e ande até o bicho certo.',
    'pt_i_corridaIngles': 'Escute em inglês e passe o carro no desenho certo.',
    'pt_quase': 'Quase! Tente outra vez.',
    'pt_elogio1': 'Você conseguiu, Levi!', 'pt_elogio2': 'Muito bem! Você se esforçou!',
    'pt_elogio3': 'Que legal! Você não desistiu.', 'pt_elogio4': 'Mandou bem, explorador!',
    'pt_fase': 'Fase completa! Parabéns, Levi!',
    'pt_descanso': 'Levi, que tal descansar os olhos e beber um pouco de água?',
    'pt_diga': 'Agora é a sua vez. Diga em inglês:',
    'pt_outra': 'Boa tentativa! Escute e diga de novo.',
    'pt_queplaca': 'Que palavra é esta? Leia as placas.',
    'pt_onde': 'Escute. Onde está:',
    'pt_menos': 'menos', 'pt_vezes': 'vezes', 'pt_onumero': 'O número', 'pt_emingles': 'em inglês, é:',
    'pt_chegada': 'Bandeirada! Você chegou em primeiro lugar!',
    'pt_va': 'Vá até o número:', 'pt_depois': 'Qual número vem depois do:',
    'pt_quanto': 'Quanto é:', 'pt_mais': 'mais',
}
EN = {'en_great': 'Great job!', 'en_awesome': 'Awesome!', 'en_didit': 'You did it!',
      'en_plus': 'plus', 'en_minus': 'minus', 'en_times': 'times', 'en_is': 'is'}
LENTO = {}
for pt, silabas, en in PALAVRAS:
    PT[f'pt_escreve_{pt}'] = f'Vamos escrever: {pt}. Olhe como se escreve.'
    PT[f'pt_w_{pt}'] = f'{silabas} {pt.capitalize()}!'
    PT[f'pt_em_{pt}'] = f'{pt.capitalize()}, em inglês, é:'
    EN[f'en_{en}'] = f'{en.capitalize()}.'
    LENTO[f'en_s_{en}'] = f'{en.capitalize()}.'
for i in range(1, 101):
    pt = extenso(i, PT_UN, PT_DEZ, ' e ', 'cem')
    en = extenso(i, EN_UN, EN_DEZ, '-', 'one hundred')
    PT[f'pt_n{i}'] = f'{pt.capitalize()}!'
    EN[f'en_n{i}'] = f'{en.capitalize()}!'
    LENTO[f'en_s_n{i}'] = f'{en.capitalize()}.'
for letra, nome in LETRAS.items():
    PT[f'pt_l_{letra}'] = nome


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
    # só grava o que falta: para refazer uma fala, apague o mp3 dela
    for velho in glob.glob(os.path.join(out, '*.mp3')):
        if os.path.basename(velho)[:-4] not in {**PT, **EN, **LENTO}:
            os.remove(velho)
    with tempfile.TemporaryDirectory() as tmp:
        for itens, voz, lingua, ritmo in ((PT, 'pf_dora', 'pt-br', 0.92), (EN, 'af_heart', 'en-us', 0.85),
                                          (LENTO, 'af_heart', 'en-us', 0.55)):
            for chave, texto in itens.items():
                if os.path.exists(os.path.join(out, chave + '.mp3')):
                    continue
                amostras, taxa = k.create(texto, voice=voz, speed=ritmo, lang=lingua)
                wav = os.path.join(tmp, chave + '.wav')
                sf.write(wav, amostras, taxa)
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '40k',
                                os.path.join(out, chave + '.mp3')], check=True)
    print(len(PT) + len(EN) + len(LENTO), 'falas geradas')


if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else '.'
    if arg != '--empacotar':
        gera(arg)
    empacota()
