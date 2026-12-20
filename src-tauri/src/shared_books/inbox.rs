use super::{BATCH, Failure, Pending, Profile, supported};
use std::{
    collections::HashSet,
    fs,
    io::{ErrorKind, Write},
    path::Path,
    time::Duration,
};

const PART_EXPIRY: Duration = Duration::from_secs(86400);
const PROFILES: [Profile; 2] = [Profile::En, Profile::Ja];

pub(super) fn selected(root: &Path) -> Result<Option<Profile>, Failure> {
    let path = root.join(".profile");
    match fs::symlink_metadata(&path) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
        Ok(meta) if !meta.is_file() || meta.len() > 8 => return Err(Failure::Invalid),
        Ok(_) => {}
    }
    Ok(match fs::read(path)?.as_slice() {
        b"en" => Some(Profile::En),
        b"ja" => Some(Profile::Ja),
        _ => None,
    })
}

fn remember(root: &Path, profile: Profile) -> Result<(), Failure> {
    let target = <&str>::from(profile);
    if selected(root)?.map(<&str>::from) != Some(target) {
        let mut file = tempfile::Builder::new()
            .prefix(".part-")
            .tempfile_in(root)?;
        file.write_all(target.as_bytes())?;
        file.as_file().sync_all()?;
        // The share extension can read the previous choice during this write.
        file.persist(root.join(".profile")).map_err(|e| e.error)?;
    }
    Ok(())
}

pub(super) fn ensure_dir(dir: &Path) -> Result<(), Failure> {
    fs::create_dir_all(dir)?;
    if !fs::symlink_metadata(dir)?.is_dir() {
        return Err(Failure::Invalid);
    }
    Ok(())
}

pub(super) fn entries(dir: &Path, profile: Option<Profile>) -> Result<Vec<Pending>, Failure> {
    match fs::symlink_metadata(dir) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error.into()),
        Ok(meta) if !meta.is_dir() => return Err(Failure::Invalid),
        Ok(_) => {}
    }
    let mut files = Vec::new();
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let Some(file) = entry.file_name().to_str().map(String::from) else {
            continue;
        };
        let meta = match entry.metadata() {
            Err(e) if e.kind() == ErrorKind::NotFound => continue,
            other => other?,
        };
        if !meta.is_file() {
            continue;
        }
        if file.starts_with(".part-") {
            if meta
                .modified()?
                .elapsed()
                .is_ok_and(|age| age > PART_EXPIRY)
            {
                let _ = fs::remove_file(entry.path());
            }
            continue;
        }
        let Some((id, name)) = file.split_once("--") else {
            continue;
        };
        if id.is_empty() || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
            continue;
        }
        files.push(Pending {
            id: id.into(),
            name: if name.is_empty() {
                "error.invalid".into()
            } else {
                name.into()
            },
            size: if supported(name, meta.len()) {
                meta.len()
            } else {
                0
            },
            profile,
            path: entry.path(),
        });
    }
    Ok(files)
}

fn assigned(root: &Path) -> Result<Vec<Pending>, Failure> {
    let mut files = Vec::new();
    for profile in PROFILES {
        files.extend(entries(&root.join(<&str>::from(profile)), Some(profile))?);
    }
    Ok(files)
}

pub(super) fn next_batch(
    root: &Path,
    profile: Profile,
    skip: Vec<String>,
) -> Result<Vec<Pending>, Failure> {
    if skip.len() > 512 {
        return Err(Failure::Invalid);
    }
    remember(root, profile)?;
    let mut files = assigned(root)?;
    let destination = root.join(<&str>::from(profile));
    let mut unassigned = entries(root, None)?;
    unassigned.extend(entries(&root.join("unassigned"), None)?);
    if !unassigned.is_empty() {
        ensure_dir(&destination)?;
    }
    let mut ids: HashSet<_> = if unassigned.is_empty() {
        HashSet::new()
    } else {
        files.iter().map(|file| file.id.clone()).collect()
    };
    // Bind the full legacy/first-run backlog before returning the first ten. A
    // language change between batches must never redirect the remaining books.
    for mut item in unassigned {
        while !ids.insert(item.id.clone()) {
            item.id = format!("{:032x}", rand::random::<u128>());
        }
        let target = destination.join(format!("{}--{}", item.id, item.name));
        fs::rename(&item.path, &target)?;
        item.path = target;
        item.profile = Some(profile);
        files.push(item);
    }
    let skip: HashSet<_> = skip.into_iter().collect();
    files.retain(|item| !skip.contains(&item.id));
    files.sort_by(|a, b| a.name.cmp(&b.name).then(a.id.cmp(&b.id)));
    files.truncate(BATCH);
    Ok(files)
}

pub(super) fn find(root: &Path, id: &str) -> Result<Pending, Failure> {
    let mut matches = assigned(root)?.into_iter().filter(|file| file.id == id);
    let item = matches.next().ok_or(Failure::Missing)?;
    if matches.next().is_some() {
        return Err(Failure::Invalid);
    }
    Ok(item)
}
