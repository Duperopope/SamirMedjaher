import unittest
from build_application_pages import transcript

class TranscriptTests(unittest.TestCase):
    def test_sentences_are_readable_across_cues(self):
        self.assertEqual(transcript('WEBVTT\n\n1\n00:00.000 --> 00:02.000\nPréparez votre trajet\n\n2\n00:02.000 --> 00:04.000\navant de partir.\n\n3\n00:04.000 --> 00:06.000\nGardez le résultat.'), '<p>Préparez votre trajet avant de partir.</p>\n<p>Gardez le résultat.</p>')
    def test_caption_markup_is_not_html(self):
        self.assertEqual(transcript('WEBVTT\n\n00:00.000 --> 00:02.000\n<v Voix><b>Bonjour</b> &lt;texte&gt;.'), '<p>Bonjour &lt;texte&gt;.</p>')
    def test_empty_caption_file_is_rejected(self):
        with self.assertRaises(ValueError): transcript('WEBVTT\n')

if __name__ == '__main__': unittest.main()
