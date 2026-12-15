"""Build the publication from an explicit list. Never publish the working tree."""
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
LIST = ROOT / 'scripts' / 'public-files.txt'
# Build-time only. These rules never reach the browser.
PRIVATE = re.compile(r'workers\.dev|career[- ]?(?:os|owner|portal)|portal[-_]suivi|coulisses|#invite=|service_role|supabase_secret|sb_secret_', re.I)
TEXT = {'.html', '.svg', '.js', '.css', '.json', '.xml'}


def prepare(root, paths, output):
    if output.exists():
        raise ValueError(f'{output} already exists. Use a fresh output directory.')
    if not paths or len(paths) != len(set(paths)):
        raise ValueError('Missing or duplicate public file list')
    for item in paths:
        path = root / item
        if Path(item).is_absolute() or '..' in Path(item).parts or not path.is_file() or path.resolve() != path or not path.is_relative_to(root):
            raise ValueError(f'Invalid public path: {item}')
        if path.suffix in TEXT and PRIVATE.search(path.read_text(encoding="utf-8")):
            raise ValueError(f'Private reference: {item}')
    output.mkdir()
    for item in paths:
        target = output / item
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / item, target)


if __name__ == '__main__':
    paths = LIST.read_text().splitlines()
    prepare(ROOT, paths, ROOT / '_site')
    print(f'{len(paths)} files staged.')
